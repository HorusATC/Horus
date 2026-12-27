package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import java.util.function.Supplier;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AtisService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.GetAllAircraftLocationsWithRiskUseCase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.RouteSuggestionService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioServiceImpl;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.aggregate.airspace.AirspaceManagement;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.aggregate.airspace.AirspaceManagementImpl;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.AirportDirectory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDataSource;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.FixPositionRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.RouteDataRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.UniformWindField;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherCellProvider;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindField;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindFieldProvider;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsaDataSource;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AirportCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AtsRouteFixPositionRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.MsaCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;

/**
 * Domain and application layer bean configuration.
 * Provides beans that were previously auto-discovered via @Service.
 */
@Configuration
public class AtcSimulatorDomainConfig {

    @Bean
    public GetAllAircraftLocationsWithRiskUseCase getAllAircraftLocationsWithRiskUseCase(
            AircraftRepository aircraftRepository,
            ConflictAlertService conflictAlertService,
            MsawDetector msawDetector,
            WeatherAlertDetector weatherAlertDetector,
            SessionRecorder sessionRecorder) {
        return new GetAllAircraftLocationsWithRiskUseCase(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                sessionRecorder);
    }

    @Bean
    public WeatherAlertDetector weatherAlertDetector(WeatherCellProvider weatherCellProvider) {
        return new WeatherAlertDetector(weatherCellProvider);
    }

    @Bean
    public RunwayCatalog runwayCatalog() {
        return new RunwayCatalog();
    }

    @Bean
    public AirportCatalog airportCatalog(RunwayCatalog runwayCatalog) {
        return new AirportCatalog(runwayCatalog);
    }

    @Bean
    public AtsRouteFixPositionRepository atsRouteFixPositionRepository(AirportCatalog airportCatalog) {
        return new AtsRouteFixPositionRepository(airportCatalog);
    }

    @Bean
    public MsaCatalog msaCatalog() {
        return new MsaCatalog();
    }

    @Bean
    public ProcedureCatalog procedureCatalog() {
        return new ProcedureCatalog();
    }

    @Bean
    public MsawDetector msawDetector(MsaDataSource msaDataSource, RunwayDataSource runwayDataSource) {
        return new MsawDetector(msaDataSource, runwayDataSource);
    }

    @Bean
    public RouteSuggestionService routeSuggestionService(RouteDataRepository routeDataRepository) {
        return new RouteSuggestionService(routeDataRepository);
    }

    @Bean
    public AirspaceManagement airspaceManagement(AircraftRepository aircraftRepository,
                                                 FixPositionRepository fixPositionRepository) {
        return new AirspaceManagementImpl(aircraftRepository, fixPositionRepository);
    }

    @Bean
    public ScenarioService scenarioService(AirspaceManagement airspaceManagement) {
        return new ScenarioServiceImpl(airspaceManagement);
    }

    @Bean
    public AtisService atisService(AirportDirectory airportDirectory) {
        return new AtisService(airportDirectory);
    }

    @Bean
    @Qualifier("sessionWind")
    public Supplier<UniformWind> sessionWindSupplier(AtisService atisService) {
        return atisService::getSessionWind;
    }

    @Bean
    @Qualifier("ambientWindField")
    public Supplier<WindField> ambientWindFieldSupplier(
            AtisService atisService, WindFieldProvider windFieldProvider) {
        return () -> windFieldProvider
                .currentWindField()
                .orElseGet(() -> UniformWindField.of(atisService.getSessionWind()));
    }

}
