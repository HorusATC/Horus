package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position;

/**
 * Raw lat/lon without Longitude's wrap normalization so /ats/airports JSON digits stay stable.
 */
public record GeoPoint(double latitude, double longitude) {

    public GeoPoint {
        if (latitude < -90.0 || latitude > 90.0) {
            throw new IllegalArgumentException("latitude out of range: " + latitude);
        }
        if (longitude < -180.0 || longitude > 180.0) {
            throw new IllegalArgumentException("longitude out of range: " + longitude);
        }
    }
}
