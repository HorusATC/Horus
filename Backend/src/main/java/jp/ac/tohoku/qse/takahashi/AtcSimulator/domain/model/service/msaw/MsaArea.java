package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;

import java.util.List;

public record MsaArea(String id, String name, double minimumAltitudeFt, List<MsaLatLon> polygon) {}
