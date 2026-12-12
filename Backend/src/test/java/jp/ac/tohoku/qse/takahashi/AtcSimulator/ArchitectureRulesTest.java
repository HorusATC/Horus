package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * Static architecture rules over {@code src/main/java} (plain source scan; no Spring context).
 * Replaces prose rules about layering, javax and request validation.
 *
 * <p>Each rule is a pure function over {@code Map<relative path, source text>} so the same
 * function is run on the real tree (must be clean) and on in-memory fixtures (must report).
 * The two frozen allow-lists record violations that exist today; they may only shrink:
 * a stale entry (listed file no longer violates) fails the test too.
 */
class ArchitectureRulesTest {

    private static final Path MAIN_JAVA = Paths.get("src/main/java").toAbsolutePath().normalize();
    private static final String BASE = "jp/ac/tohoku/qse/takahashi/AtcSimulator/";

    /** domain/** and application/** files that import infrastructure or interfaces today (frozen). */
    static final Set<String> LAYER_ALLOW_LIST = Set.of(
            BASE + "domain/model/service/msaw/MsawDetector.java",
            BASE + "application/GetAllAircraftLocationsWithRiskUseCase.java",
            BASE + "application/AircraftFactory.java",
            BASE + "application/AtisService.java",
            BASE + "application/ConflictAlertService.java",
            BASE + "application/FlightPlanFromDtoConverter.java",
            BASE + "application/RouteSuggestionService.java",
            BASE + "application/ProcedureSpawnSupport.java");

    /** {@code @RequestBody} parameters without {@code @Valid} today (frozen): "<file>#<parameter type>". */
    static final Set<String> VALID_ALLOW_LIST = Set.of(
            BASE + "interfaces/api/CreateAircraftService.java#List<CreateAircraftDto>");

    private static final Pattern IMPORT_INFRA_OR_INTERFACES =
            Pattern.compile("(?m)^import\\s+(static\\s+)?jp\\.ac\\.tohoku\\.qse\\.takahashi\\.AtcSimulator\\.(infrastructure|interfaces)\\.");
    private static final Pattern IMPORT_SPRING = Pattern.compile("(?m)^import\\s+(static\\s+)?org\\.springframework\\.");
    private static final Pattern IMPORT_JAVAX =
            Pattern.compile("(?m)^import\\s+(static\\s+)?javax\\.(validation|servlet|annotation|persistence|transaction)\\.");
    private static final Pattern REQUEST_BODY = Pattern.compile("@RequestBody\\b");

    // Exact annotation tokens only; substring matches would exempt @ConfigurationProperties / @ComponentScan.
    private static final List<Pattern> SPRING_ENTRY_ANNOTATIONS = List.of(
            "@SpringBootApplication",
            "@RestController",
            "@Controller",
            "@Service",
            "@Component",
            "@Repository",
            "@Configuration",
            "@ControllerAdvice",
            "@RestControllerAdvice").stream()
            .map(name -> Pattern.compile(Pattern.quote(name) + "(?!\\w)"))
            .toList();

    // ---- rules (pure) -----------------------------------------------------------------------

    /** domain/** must not import org.springframework.* . */
    static List<String> domainSpringImports(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (path.startsWith(BASE + "domain/") && IMPORT_SPRING.matcher(src).find()) {
                out.add(path);
            }
        });
        return out;
    }

    /** domain/** and application/** files importing infrastructure|interfaces, minus the allow-list. */
    static List<String> newLayerViolations(Map<String, String> files, Set<String> allowList) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            boolean inScope = path.startsWith(BASE + "domain/") || path.startsWith(BASE + "application/");
            if (inScope && IMPORT_INFRA_OR_INTERFACES.matcher(src).find() && !allowList.contains(path)) {
                out.add(path);
            }
        });
        return out;
    }

    /** Allow-listed layer entries that no longer violate (the list must shrink when code is fixed). */
    static List<String> staleLayerAllowEntries(Map<String, String> files, Set<String> allowList) {
        List<String> out = new ArrayList<>();
        for (String path : allowList) {
            String src = files.get(path);
            if (src == null || !IMPORT_INFRA_OR_INTERFACES.matcher(src).find()) {
                out.add(path);
            }
        }
        return out;
    }

    static List<String> javaxImports(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (IMPORT_JAVAX.matcher(src).find()) {
                out.add(path);
            }
        });
        return out;
    }

    /** Every @RequestBody parameter must also carry @Valid; returns "<file>#<parameter type>" for each miss. */
    static List<String> requestBodyWithoutValid(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            Matcher m = REQUEST_BODY.matcher(src);
            while (m.find()) {
                int start = Math.max(src.lastIndexOf('(', m.start()), src.lastIndexOf(',', m.start()));
                int endParen = src.indexOf(')', m.end());
                int endComma = src.indexOf(',', m.end());
                int end = endComma >= 0 && endComma < endParen && src.substring(m.end(), endComma).indexOf('<') < 0
                        ? endComma : endParen;
                String parameter = src.substring(start + 1, end).trim();
                if (!Pattern.compile("@Valid\\b").matcher(parameter).find()) {
                    String type = parameter.replaceAll("@\\w+(\\([^)]*\\))?\\s*", "").trim();
                    type = type.substring(0, type.lastIndexOf(' ') < 0 ? type.length() : type.lastIndexOf(' ')).trim();
                    out.add(path + "#" + type);
                }
            }
        });
        return out;
    }

    // Detect definitions only; `EARTH_RADIUS == …` must not count as a declaration.
    static List<String> earthRadiusDefinitionFiles(Map<String, String> files) {
        Pattern literal = Pattern.compile("(?<!\\d)(6378|6371)(\\.\\d+)?(?!\\d)");
        Pattern fieldDecl = Pattern.compile("\\bEARTH_RADIUS\\w*\\s*=(?!=)");
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            String body = stripCommentsAndStringLiterals(src);
            if (literal.matcher(body).find() || fieldDecl.matcher(body).find()) {
                out.add(path);
            }
        });
        return out;
    }

    static List<String> haversineImplementationFiles(Map<String, String> files) {
        Pattern haversine = Pattern.compile("atan2\\(Math\\.sqrt");
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            String body = stripCommentsAndStringLiterals(src);
            if (haversine.matcher(body).find()) {
                out.add(path);
            }
        });
        return out;
    }

    // Planar longitude correction must stay in PositionUtils only.
    static List<String> planarApproximationImplementationFiles(Map<String, String> files) {
        Pattern cosAndRadius = Pattern.compile("(?m)^.*Math\\.cos\\(.*EARTH_RADIUS.*$|^.*EARTH_RADIUS.*Math\\.cos\\(.*$");
        Pattern corrected = Pattern.compile("correctedDeltaLon");
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            String body = stripCommentsAndStringLiterals(src);
            if (cosAndRadius.matcher(body).find() || corrected.matcher(body).find()) {
                out.add(path);
            }
        });
        return out;
    }

    private static final Pattern ICAO_OR_AIRPORT_IDENT =
            Pattern.compile("\\b\\w*(?i:icao|airport)\\w*\\b");
    private static final Pattern CASE_FOLD_CALL =
            Pattern.compile("\\.(?:toUpperCase|toLowerCase|equalsIgnoreCase)\\s*\\(");
    private static final Pattern FORBIDDEN_STRING_DECL = Pattern.compile(
            "(?m)^\\s*(?:public|protected|private|static|final|volatile|transient|\\s)*String\\s+"
                    + "(\\w*(?:icao|airport|origin|destination|departure|arrival)\\w*)\\b",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern CALL_RECEIVER = Pattern.compile("([\\w$]+)\\s*$");

    /** ICAO/airport identifiers must not call case-folding helpers outside AirportIcao/Iata.parse. */
    static List<String> airportCaseFoldFiles(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (path.endsWith("/AirportIcao.java") || path.endsWith("/AirportIata.java")) {
                return;
            }
            String body = stripCommentsAndStringLiterals(src);
            Matcher caseFold = CASE_FOLD_CALL.matcher(body);
            while (caseFold.find()) {
                Matcher receiver = CALL_RECEIVER.matcher(body.substring(0, caseFold.start()));
                if (receiver.find() && ICAO_OR_AIRPORT_IDENT.matcher(receiver.group(1)).matches()) {
                    out.add(path);
                    break;
                }
            }
        });
        return out;
    }

    /** Outside interfaces/, String declarations whose names look like airport codes are forbidden. */
    static List<String> rawAirportStringDeclarationFiles(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (path.contains("/interfaces/")) {
                return;
            }
            String body = stripCommentsAndStringLiterals(src);
            Matcher m = FORBIDDEN_STRING_DECL.matcher(body);
            while (m.find()) {
                String name = m.group(1);
                String lower = name.toLowerCase();
                if (lower.contains("iata") || lower.equals("name") || lower.contains("airportname")) {
                    continue;
                }
                out.add(path);
                break;
            }
        });
        return out;
    }

    static List<String> unreferencedTopLevelTypes(Map<String, String> files) {
        Map<String, String> stripped = files.entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        e -> stripCommentsAndStringLiterals(e.getValue()),
                        (a, b) -> a,
                        TreeMap::new));
        List<String> out = new ArrayList<>();
        for (Map.Entry<String, String> entry : files.entrySet()) {
            String path = entry.getKey();
            String typeName = typeNameFromPath(path);
            if (isSpringEntryPoint(stripped.get(path))) {
                continue;
            }
            Pattern word = Pattern.compile("\\b" + Pattern.quote(typeName) + "\\b");
            boolean referenced = false;
            for (Map.Entry<String, String> other : stripped.entrySet()) {
                if (other.getKey().equals(path)) {
                    continue;
                }
                if (word.matcher(other.getValue()).find()) {
                    referenced = true;
                    break;
                }
            }
            if (!referenced) {
                out.add(path);
            }
        }
        return out;
    }

    static String typeNameFromPath(String path) {
        int slash = path.lastIndexOf('/');
        String file = slash < 0 ? path : path.substring(slash + 1);
        return file.endsWith(".java") ? file.substring(0, file.length() - 5) : file;
    }

    static boolean isSpringEntryPoint(String sourceWithoutComments) {
        for (Pattern annotation : SPRING_ENTRY_ANNOTATIONS) {
            if (annotation.matcher(sourceWithoutComments).find()) {
                return true;
            }
        }
        return false;
    }

    // Strip line/block comments and quoted literals so comment-only type names do not count as references.
    static String stripCommentsAndStringLiterals(String src) {
        StringBuilder out = new StringBuilder(src.length());
        int i = 0;
        while (i < src.length()) {
            char c = src.charAt(i);
            if (c == '/' && i + 1 < src.length()) {
                char next = src.charAt(i + 1);
                if (next == '/') {
                    i += 2;
                    while (i < src.length() && src.charAt(i) != '\n') {
                        i++;
                    }
                    continue;
                }
                if (next == '*') {
                    i += 2;
                    while (i + 1 < src.length() && !(src.charAt(i) == '*' && src.charAt(i + 1) == '/')) {
                        i++;
                    }
                    i = Math.min(i + 2, src.length());
                    continue;
                }
            }
            if (c == '"') {
                i++;
                while (i < src.length()) {
                    char ch = src.charAt(i);
                    if (ch == '\\') {
                        i += 2;
                        continue;
                    }
                    if (ch == '"') {
                        i++;
                        break;
                    }
                    i++;
                }
                continue;
            }
            if (c == '\'') {
                i++;
                while (i < src.length()) {
                    char ch = src.charAt(i);
                    if (ch == '\\') {
                        i += 2;
                        continue;
                    }
                    if (ch == '\'') {
                        i++;
                        break;
                    }
                    i++;
                }
                continue;
            }
            out.append(c);
            i++;
        }
        return out.toString();
    }

    // ---- real tree --------------------------------------------------------------------------

    @Test
    void domainDoesNotImportSpring() throws IOException {
        assertThat(domainSpringImports(mainSources())).isEmpty();
    }

    @Test
    void domainAndApplicationDoNotAddInfrastructureOrInterfacesImports() throws IOException {
        Map<String, String> files = mainSources();
        assertThat(newLayerViolations(files, LAYER_ALLOW_LIST))
                .as("new domain/application -> infrastructure|interfaces import (do not extend the allow-list)")
                .isEmpty();
        assertThat(staleLayerAllowEntries(files, LAYER_ALLOW_LIST))
                .as("allow-list entry no longer violates: remove it from LAYER_ALLOW_LIST")
                .isEmpty();
    }

    @Test
    void noJavaxValidationServletAnnotationPersistenceImports() throws IOException {
        assertThat(javaxImports(mainSources())).isEmpty();
    }

    @Test
    void everyRequestBodyParameterIsValidated() throws IOException {
        List<String> missing = new ArrayList<>(requestBodyWithoutValid(mainSources()));
        List<String> unexpected = new ArrayList<>(missing);
        unexpected.removeAll(VALID_ALLOW_LIST);
        assertThat(unexpected).as("@RequestBody without @Valid").isEmpty();
        List<String> stale = new ArrayList<>(VALID_ALLOW_LIST);
        stale.removeAll(missing);
        assertThat(stale).as("VALID_ALLOW_LIST entry no longer needed").isEmpty();
    }

    @Test
    void everyTopLevelTypeIsReferencedFromProductionOrIsASpringEntry() throws IOException {
        assertThat(unreferencedTopLevelTypes(mainSources()))
                .as("unreferenced top-level type (delete it or wire a production reference; no allow-list)")
                .isEmpty();
    }

    @Test
    void earthRadiusIsDefinedOnlyInAtcSimulatorConstants() throws IOException {
        assertThat(earthRadiusDefinitionFiles(mainSources()))
                .as("earth-radius literal or EARTH_RADIUS field must live only in AtcSimulatorConstants")
                .containsExactly(BASE + "shared/constants/AtcSimulatorConstants.java");
    }

    @Test
    void distanceImplementationsLiveInSingleUtilityEach() throws IOException {
        Map<String, String> files = mainSources();
        assertThat(haversineImplementationFiles(files))
                .as("haversine atan2(Math.sqrt must live only in GeodeticUtils")
                .containsExactly(BASE + "shared/utility/GeodeticUtils.java");
        assertThat(planarApproximationImplementationFiles(files))
                .as("planar mean-latitude correction must live only in PositionUtils")
                .containsExactly(BASE + "shared/utility/PositionUtils.java");
    }

    @Test
    void airportIdentifiersAreNotCaseFoldedOutsideParse() throws IOException {
        assertThat(airportCaseFoldFiles(mainSources())).isEmpty();
    }

    @Test
    void airportCodeStringsOutsideInterfacesAreTyped() throws IOException {
        assertThat(rawAirportStringDeclarationFiles(mainSources())).isEmpty();
    }

    // ---- fail-proof fixtures: each rule must report a constructed violation --------------------

    @Test
    void ruleFixturesProveEveryRuleCanFail() {
        String pkg = "package jp.ac.tohoku.qse.takahashi.AtcSimulator;\n";
        String imp = "import jp.ac.tohoku.qse.takahashi.AtcSimulator.";
        Map<String, String> bad = new TreeMap<>();
        bad.put(BASE + "domain/Spring.java", pkg + "import org.springframework.stereotype.Service;\nclass A {}\n");
        bad.put(BASE + "domain/Infra.java", pkg + imp + "infrastructure.fix.MsaCatalog;\nclass B {}\n");
        bad.put(BASE + "application/Dto.java", pkg + imp + "interfaces.dto.CreateAircraftDto;\nclass C {}\n");
        bad.put(BASE + "shared/Javax.java", pkg + "import javax.validation.Valid;\nclass D {}\n");
        bad.put(BASE + "interfaces/api/NoValid.java", pkg
                + "class E { void f(@RequestBody Foo foo) {} void g(@RequestBody @Valid Bar bar, int x) {}"
                + " void h(@Valid @RequestBody Baz baz) {} }\n");
        bad.put(BASE + "domain/Orphan.java", pkg + "class Orphan {}\n");
        bad.put(BASE + "domain/CommentOnly.java", pkg + "class CommentOnly {}\n");
        bad.put(BASE + "domain/MentionsComment.java", pkg + "// uses CommentOnly\nclass MentionsComment {}\n");
        bad.put(BASE + "domain/ConfigProps.java", pkg + "@ConfigurationProperties\nclass ConfigProps {}\n");
        bad.put(BASE + "interfaces/api/Entry.java", pkg + "import org.springframework.web.bind.annotation.RestController;\n@RestController\nclass Entry {}\n");
        bad.put(BASE + "shared/constants/AtcSimulatorConstants.java",
                pkg + "class AtcSimulatorConstants { public static final double EARTH_RADIUS = 6378.1; }\n");
        bad.put(BASE + "shared/OtherRadius.java",
                pkg + "class OtherRadius { double r = 6371.0; }\n");
        bad.put(BASE + "shared/utility/GeodeticUtils.java",
                pkg + "class GeodeticUtils { double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); }\n");
        bad.put(BASE + "shared/OtherHaversine.java",
                pkg + "class OtherHaversine { double c = Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)); }\n");
        bad.put(BASE + "shared/utility/PositionUtils.java",
                pkg + "class PositionUtils { double e = d * Math.cos(lat) * EARTH_RADIUS * k; }\n");
        bad.put(BASE + "shared/OtherPlanar.java",
                pkg + "class OtherPlanar { double correctedDeltaLon = d * Math.cos(lat); }\n");
        bad.put(BASE + "application/Fold.java",
                pkg + "class Fold {\n  void f(String airportIcao) { airportIcao.toUpperCase(); }\n}\n");
        bad.put(BASE + "application/RawString.java",
                pkg + "class RawString {\n  String airportIcao;\n}\n");
        bad.put(BASE + "domain/model/valueObject/Airport/AirportIcao.java",
                pkg + "class AirportIcao {\n  String parse(String raw) { return raw.toUpperCase(); }\n}\n");

        assertThat(domainSpringImports(bad)).containsExactly(BASE + "domain/Spring.java");
        assertThat(newLayerViolations(bad, Set.of()))
                .containsExactlyInAnyOrder(BASE + "domain/Infra.java", BASE + "application/Dto.java");
        assertThat(newLayerViolations(bad, Set.of(BASE + "domain/Infra.java")))
                .containsExactly(BASE + "application/Dto.java");
        assertThat(staleLayerAllowEntries(bad, Set.of(BASE + "domain/Spring.java", BASE + "domain/Gone.java")))
                .containsExactlyInAnyOrder(BASE + "domain/Spring.java", BASE + "domain/Gone.java");
        assertThat(javaxImports(bad)).containsExactly(BASE + "shared/Javax.java");
        assertThat(requestBodyWithoutValid(bad)).containsExactly(BASE + "interfaces/api/NoValid.java#Foo");

        assertThat(earthRadiusDefinitionFiles(bad)).containsExactly(
                BASE + "shared/OtherRadius.java",
                BASE + "shared/constants/AtcSimulatorConstants.java");
        assertThat(earthRadiusDefinitionFiles(Map.of(
                        BASE + "shared/CompareRadius.java",
                        pkg + "class CompareRadius { boolean eq = EARTH_RADIUS == other; }\n")))
                .as("EARTH_RADIUS == must not count as a field declaration")
                .isEmpty();
        assertThat(haversineImplementationFiles(bad)).containsExactly(
                BASE + "shared/OtherHaversine.java",
                BASE + "shared/utility/GeodeticUtils.java");
        assertThat(planarApproximationImplementationFiles(bad)).containsExactly(
                BASE + "shared/OtherPlanar.java",
                BASE + "shared/utility/PositionUtils.java");
        assertThat(airportCaseFoldFiles(bad)).containsExactly(BASE + "application/Fold.java");
        assertThat(rawAirportStringDeclarationFiles(bad)).containsExactly(BASE + "application/RawString.java");

        assertThat(unreferencedTopLevelTypes(bad)).containsExactly(
                BASE + "application/Dto.java",
                BASE + "application/Fold.java",
                BASE + "application/RawString.java",
                BASE + "domain/CommentOnly.java",
                BASE + "domain/ConfigProps.java",
                BASE + "domain/Infra.java",
                BASE + "domain/MentionsComment.java",
                BASE + "domain/Orphan.java",
                BASE + "domain/Spring.java",
                BASE + "domain/model/valueObject/Airport/AirportIcao.java",
                BASE + "interfaces/api/NoValid.java",
                BASE + "shared/Javax.java",
                BASE + "shared/OtherHaversine.java",
                BASE + "shared/OtherPlanar.java",
                BASE + "shared/OtherRadius.java",
                BASE + "shared/constants/AtcSimulatorConstants.java",
                BASE + "shared/utility/GeodeticUtils.java",
                BASE + "shared/utility/PositionUtils.java");
    }

    // ---- helpers ----------------------------------------------------------------------------

    private static Map<String, String> mainSources() throws IOException {
        Map<String, String> files = new TreeMap<>();
        try (Stream<Path> walk = Files.walk(MAIN_JAVA)) {
            for (Path p : (Iterable<Path>) walk.filter(f -> f.toString().endsWith(".java"))::iterator) {
                files.put(MAIN_JAVA.relativize(p).toString().replace('\\', '/'), Files.readString(p, StandardCharsets.UTF_8));
            }
        }
        assertThat(files).as("source scan must find the production tree").hasSizeGreaterThan(100);
        return files;
    }
}
