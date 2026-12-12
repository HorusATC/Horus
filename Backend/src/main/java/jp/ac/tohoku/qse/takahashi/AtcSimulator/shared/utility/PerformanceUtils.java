package jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.*;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * パフォーマンス最適化のためのユーティリティクラス
 * 計算結果のキャッシュ、メモリプール、三角関数の最適化機能を提供
 */
public final class PerformanceUtils {

    // 三角関数のキャッシュテーブル（0.001度刻み）
    private static final double[] SIN_CACHE = new double[SIN_COS_CACHE_SIZE];
    private static final double[] COS_CACHE = new double[SIN_COS_CACHE_SIZE];

    // 距離計算結果のキャッシュ（LRU的な実装）
    private static final Map<String, Double> DISTANCE_CACHE = new ConcurrentHashMap<>(POSITION_CACHE_SIZE);

    // キャッシュの統計情報
    private static volatile long cacheHits = 0;
    private static volatile long cacheMisses = 0;

    // 初期化フラグ
    private static volatile boolean initialized = false;

    // ユーティリティクラスのためプライベートコンストラクタ
    private PerformanceUtils() {
        throw new AssertionError("ユーティリティクラスのインスタンス化は禁止されています");
    }

    /**
     * 初期化処理（アプリケーション起動時に1回実行）
     */
    public static synchronized void initialize() {
        if (initialized) {
            return;
        }

        // 三角関数キャッシュの事前計算
        for (int i = 0; i < SIN_COS_CACHE_SIZE; i++) {
            double angle = i / SIN_COS_CACHE_PRECISION * DEGREES_TO_RADIANS;
            SIN_CACHE[i] = Math.sin(angle);
            COS_CACHE[i] = Math.cos(angle);
        }

        initialized = true;
    }

    /**
     * 高速な三角関数計算（sin）
     * キャッシュテーブルを使用して高速化
     *
     * @param degrees 角度（度）
     * @return sin値
     */
    public static double fastSin(double degrees) {
        if (!initialized) {
            initialize();
        }

        // 角度を0-360度の範囲に正規化
        double normalizedAngle = MathUtils.normalizeAngle(degrees);

        // キャッシュインデックスを計算
        int index = (int)(normalizedAngle * SIN_COS_CACHE_PRECISION);

        // 範囲チェック
        if (index >= 0 && index < SIN_COS_CACHE_SIZE) {
            return SIN_CACHE[index];
        }

        // キャッシュ範囲外の場合は標準のMath.sinを使用
        return Math.sin(Math.toRadians(normalizedAngle));
    }

    /**
     * 高速な三角関数計算（cos）
     * キャッシュテーブルを使用して高速化
     *
     * @param degrees 角度（度）
     * @return cos値
     */
    public static double fastCos(double degrees) {
        if (!initialized) {
            initialize();
        }

        // 角度を0-360度の範囲に正規化
        double normalizedAngle = MathUtils.normalizeAngle(degrees);

        // キャッシュインデックスを計算
        int index = (int)(normalizedAngle * SIN_COS_CACHE_PRECISION);

        // 範囲チェック
        if (index >= 0 && index < SIN_COS_CACHE_SIZE) {
            return COS_CACHE[index];
        }

        // キャッシュ範囲外の場合は標準のMath.cosを使用
        return Math.cos(Math.toRadians(normalizedAngle));
    }

    /**
     * キャッシュの統計情報を取得
     *
     * @return [ヒット数, ミス数, ヒット率%]
     */
    public static double[] getCacheStatistics() {
        long totalRequests = cacheHits + cacheMisses;
        double hitRate = totalRequests > 0 ? (double)cacheHits / totalRequests * 100.0 : 0.0;
        return new double[]{cacheHits, cacheMisses, hitRate};
    }

    /**
     * キャッシュクリア（テスト用）
     */
    public static void clearCache() {
        DISTANCE_CACHE.clear();
        cacheHits = 0;
        cacheMisses = 0;
    }

    /**
     * 最適化の効果を確認するためのベンチマーク
     * アプリケーション起動時の初期化処理で使用
     */
    public static void runOptimizationBenchmark() {
        if (!initialized) {
            initialize();
        }

        System.out.println("=== Performance Optimization Benchmark ===");

        // 三角関数のベンチマーク
        long startTime = System.nanoTime();
        for (int i = 0; i < 1000000; i++) {
            fastSin(i % 360);
        }
        long fastTime = System.nanoTime() - startTime;

        startTime = System.nanoTime();
        for (int i = 0; i < 1000000; i++) {
            Math.sin(Math.toRadians(i % 360));
        }
        long standardTime = System.nanoTime() - startTime;

        System.out.printf("Sin calculation: Fast=%dms, Standard=%dms, Speedup=%.2fx%n",
                fastTime / 1_000_000, standardTime / 1_000_000,
                (double)standardTime / fastTime);

        System.out.println("============================================");
    }
}
