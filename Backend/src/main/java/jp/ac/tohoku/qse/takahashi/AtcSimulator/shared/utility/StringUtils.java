package jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility;

/**
 * 文字列処理の共通ユーティリティクラス
 * フォーマッティング、パース処理など重複しがちな文字列操作を集約
 */
public final class StringUtils {

    // ユーティリティクラスのためプライベートコンストラクタ
    private StringUtils() {
        throw new AssertionError("ユーティリティクラスのインスタンス化は禁止されています");
    }

    /**
     * 文字列がnullまたは空白文字のみかを判定
     *
     * @param str 文字列
     * @return nullまたは空白文字のみの場合true
     */
    public static boolean isNullOrBlank(String str) {
        return str == null || str.trim().isEmpty();
    }

    /**
     * 航空機のレーダー表示用基本情報フォーマット
     * 各航空機タイプで共通の基本情報部分
     *
     * @param callsign コールサイン
     * @param lat 緯度
     * @param lon 経度
     * @param alt 高度
     * @param hdg ヘディング
     * @param gs 地上速度
     * @param vs 垂直速度
     * @param iHdg 指示ヘディング
     * @param iGs 指示地上速度
     * @param iAlt 指示高度
     * @param type 航空機カテゴリ
     * @param model 航空機機種
     * @return フォーマットされた基本情報文字列
     */
    public static String formatAircraftBaseInfo(String callsign, double lat, double lon, double alt,
                                              double hdg, double gs, double vs,
                                              double iHdg, double iGs, double iAlt,
                                              String type, String model) {
        return String.format("Aircraft{callsign=%s, position={latitude=%.6f, longitude=%.6f, altitude=%.0f}, " +
                "vector={heading=%.1f, groundSpeed=%.1f, verticalSpeed=%.0f}, " +
                "instructedVector={heading=%.1f, groundSpeed=%.1f, altitude=%.0f}, " +
                "type=%s, model=%s",
                callsign, lat, lon, alt, hdg, gs, vs, iHdg, iGs, iAlt, type, model);
    }
}
