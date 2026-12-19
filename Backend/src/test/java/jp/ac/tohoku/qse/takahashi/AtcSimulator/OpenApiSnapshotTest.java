package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** Backend/openapi.json is the contract the Frontend types are generated from; regenerate with UPDATE_OPENAPI=1. */
@SpringBootTest(
        properties = {
            "springdoc.writer-with-default-pretty-printer=true",
            "springdoc.writer-with-order-by-keys=true"
        })
class OpenApiSnapshotTest {
    private static final Path SNAPSHOT = Paths.get("openapi.json").toAbsolutePath().normalize();

    @Autowired private WebApplicationContext context;

    @Test
    void committedOpenApiDocumentMatchesTheControllers() throws Exception {
        String actual =
                MockMvcBuilders.webAppContextSetup(context)
                                .build()
                                .perform(get("/v3/api-docs"))
                                .andReturn()
                                .getResponse()
                                .getContentAsString(StandardCharsets.UTF_8)
                        + "\n";
        if (System.getenv("UPDATE_OPENAPI") != null) {
            Files.writeString(SNAPSHOT, actual, StandardCharsets.UTF_8);
        }
        assertThat(Files.readString(SNAPSHOT, StandardCharsets.UTF_8)).isEqualTo(actual);
    }
}
