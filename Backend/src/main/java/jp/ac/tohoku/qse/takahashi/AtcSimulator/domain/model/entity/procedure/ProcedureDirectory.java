package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure;

import java.util.Optional;

public interface ProcedureDirectory {

    Optional<InstrumentProcedure> findById(String id);
}
