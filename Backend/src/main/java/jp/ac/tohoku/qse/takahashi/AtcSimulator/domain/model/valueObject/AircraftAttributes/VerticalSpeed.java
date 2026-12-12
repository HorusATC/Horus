package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes;

/**
 * 垂直速度を表すクラス
 * 垂直速度はフィート毎分で表される
 */
public class VerticalSpeed {
    final double verticalSpeed;

    public VerticalSpeed(double verticalSpeed) {
        this.verticalSpeed = verticalSpeed;
    }

    public double toDouble() {
        return this.verticalSpeed;
    }

    @Override
    public String toString() {
        return String.valueOf(this.verticalSpeed);
    }
}
