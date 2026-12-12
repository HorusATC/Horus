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

        assertThat(domainSpringImports(bad)).containsExactly(BASE + "domain/Spring.java");
        assertThat(newLayerViolations(bad, Set.of()))
                .containsExactlyInAnyOrder(BASE + "domain/Infra.java", BASE + "application/Dto.java");
        assertThat(newLayerViolations(bad, Set.of(BASE + "domain/Infra.java")))
                .containsExactly(BASE + "application/Dto.java");
        assertThat(staleLayerAllowEntries(bad, Set.of(BASE + "domain/Spring.java", BASE + "domain/Gone.java")))
                .containsExactlyInAnyOrder(BASE + "domain/Spring.java", BASE + "domain/Gone.java");
        assertThat(javaxImports(bad)).containsExactly(BASE + "shared/Javax.java");
        assertThat(requestBodyWithoutValid(bad)).containsExactly(BASE + "interfaces/api/NoValid.java#Foo");

        assertThat(unreferencedTopLevelTypes(bad)).containsExactly(
                BASE + "application/Dto.java",
                BASE + "domain/CommentOnly.java",
                BASE + "domain/ConfigProps.java",
                BASE + "domain/Infra.java",
                BASE + "domain/MentionsComment.java",
                BASE + "domain/Orphan.java",
                BASE + "domain/Spring.java",
                BASE + "interfaces/api/NoValid.java",
                BASE + "shared/Javax.java");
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
