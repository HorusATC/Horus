package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AtisService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.UnknownAirportException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AtisStateDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.UpdateAtisRequestDto;

import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/atis")
public class AtisController {

    private static final String REVISION_MISMATCH_MESSAGE = "ATIS revision mismatch";

    private final AtisService atisService;

    public AtisController(AtisService atisService) {
        this.atisService = atisService;
    }

    @GetMapping
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", array = @ArraySchema(schema = @Schema(implementation = AtisStateDto.class))))
    public ResponseEntity<List<Map<String, Object>>> getAllAtis() {
        return ResponseEntity.ok(atisService.getAllAtis());
    }

    @PutMapping("/{airportIcao}")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "application/json", schema = @Schema(implementation = AtisStateDto.class)))
    public ResponseEntity<?> updateAtis(
            @PathVariable String airportIcao,
            @Valid @RequestBody UpdateAtisRequestDto request) {
        try {
            AirportIcao icao = AirportIcao.parse(airportIcao)
                    .orElseThrow(() -> new UnknownAirportException(airportIcao));
            if (request.isExpectedRevisionPresent()) {
                Map<String, Object> current = atisService.getAtis(icao);
                Object revisionValue = current.get("revision");
                if (!Objects.equals(request.getExpectedRevision(), revisionValue)) {
                    Map<String, Object> conflictBody = new LinkedHashMap<>(current);
                    conflictBody.put("message", REVISION_MISMATCH_MESSAGE);
                    return ResponseEntity.status(HttpStatus.CONFLICT).body(conflictBody);
                }
            }
            Character ident = null;
            if (request.getInformationIdent() != null && !request.getInformationIdent().isBlank()) {
                ident = request.getInformationIdent().charAt(0);
            }
            return ResponseEntity.ok(atisService.updateAtis(
                    icao,
                    request.getRunwayInUse(),
                    ident,
                    request.resolveWindUpdate(),
                    request.resolveQnhUpdate()));
        } catch (UnknownAirportException ex) {
            // Path variable keeps client casing; typed catch replaces message-prefix sniffing.
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "message", "Unknown airport: " + airportIcao));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "message", ex.getMessage()));
        }
    }
}
