package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Every endpoint row in the Backend README table ({@code | METHOD | `/path` | ... |}) must exist in the
 * Spring request mappings (one direction on purpose: the README table is a curated subset).
 * Path variable names and query strings are normalized away.
 */
@SpringBootTest
class ReadmeApiTableTest {

    private static final Path README = Paths.get("README.md").toAbsolutePath().normalize();
    private static final Pattern ROW =
            Pattern.compile("(?m)^\\|\\s*(GET|POST|PUT|DELETE|PATCH)\\s*\\|\\s*`([^`]+)`\\s*\\|");

    @Autowired
    private RequestMappingHandlerMapping handlerMapping;

    static Set<String> documentedEndpoints(String markdown) {
        Set<String> out = new TreeSet<>();
        Matcher m = ROW.matcher(markdown);
        while (m.find()) {
            out.add(m.group(1) + " " + normalize(m.group(2)));
        }
        return out;
    }

    static String normalize(String path) {
        int q = path.indexOf('?');
        String p = q >= 0 ? path.substring(0, q) : path;
        return p.replaceAll("\\{[^}/]+}", "{}");
    }

    @Test
    void readmeEndpointTableMatchesSpringMappings() throws IOException {
        Set<String> actual = new TreeSet<>();
        for (RequestMappingInfo info : handlerMapping.getHandlerMethods().keySet()) {
            for (String pattern : info.getPatternValues()) {
                for (var method : info.getMethodsCondition().getMethods()) {
                    actual.add(method.name() + " " + normalize(pattern));
                }
            }
        }
        Set<String> documented = documentedEndpoints(Files.readString(README, StandardCharsets.UTF_8));
        assertThat(documented).as("README endpoint table must be found (rows parsed)").hasSizeGreaterThanOrEqualTo(15);
        List<String> missing = new ArrayList<>(documented);
        missing.removeAll(actual);
        assertThat(missing).as("README documents endpoints that Spring does not map").isEmpty();
    }

    @Test
    void parserFixtureProvesTheCheckCanFail() {
        String md = "| GET | `/api/procedures?airport=RJTT` | x |\n| POST | `/api/aircraft/{callsign}/hold` | y |\n| not | a row |\n";
        assertThat(documentedEndpoints(md))
                .containsExactly("GET /api/procedures", "POST /api/aircraft/{}/hold");
        assertThat(normalize("/api/atis/{airportIcao}")).isEqualTo("/api/atis/{}");
    }
}
