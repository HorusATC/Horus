package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.io.IOException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.util.ContentCachingRequestWrapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionLimits;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@Component
@Order(Ordered.LOWEST_PRECEDENCE)
public class OperatorInputRecordingFilter extends OncePerRequestFilter {

    private static final Set<String> RECORDED_METHODS = Set.of(
            HttpMethod.POST.name(),
            HttpMethod.PUT.name(),
            HttpMethod.PATCH.name(),
            HttpMethod.DELETE.name());

    private final SessionRecorder sessionRecorder;
    private final SessionLimits sessionLimits;

    public OperatorInputRecordingFilter(SessionRecorder sessionRecorder, SessionLimits sessionLimits) {
        this.sessionRecorder = sessionRecorder;
        this.sessionLimits = sessionLimits;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String method = request.getMethod();
        if (method == null || !RECORDED_METHODS.contains(method.toUpperCase(Locale.ROOT))) {
            return true;
        }
        String path = request.getRequestURI();
        if (path == null) {
            return true;
        }
        if (path.startsWith("/api/session")) {
            return true;
        }
        return !(path.startsWith("/api/")
                || path.startsWith("/simulation/")
                || path.startsWith("/aircraft/")
                || path.startsWith("/ats/"));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        int cacheLimit = Math.addExact(sessionLimits.maxBodyBytes(), 1);
        ContentCachingRequestWrapper wrapped = request instanceof ContentCachingRequestWrapper caching
                ? caching
                : new ContentCachingRequestWrapper(request, cacheLimit);
        filterChain.doFilter(wrapped, response);

        HttpVerb verb = HttpVerb.valueOf(wrapped.getMethod().toUpperCase(Locale.ROOT));
        String pathPattern = pathPattern(wrapped);
        String path = wrapped.getRequestURI();
        Optional<String> callsign = callsignFrom(wrapped);
        String body = readBody(wrapped);
        sessionRecorder.recordOperatorInput(verb, pathPattern, path, callsign, response.getStatus(), body);
    }

    private static String pathPattern(HttpServletRequest request) {
        Object pattern = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (pattern instanceof String s && !s.isBlank()) {
            return s;
        }
        return request.getRequestURI();
    }

    @SuppressWarnings("unchecked")
    private static Optional<String> callsignFrom(HttpServletRequest request) {
        Object vars = request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        if (!(vars instanceof Map<?, ?> map)) {
            return Optional.empty();
        }
        Object callsign = map.get("callsign");
        if (callsign == null) {
            return Optional.empty();
        }
        String value = callsign.toString();
        return value.isBlank() ? Optional.empty() : Optional.of(value);
    }

    private static String readBody(ContentCachingRequestWrapper request) {
        byte[] buf = request.getContentAsByteArray();
        if (buf.length == 0) {
            return "";
        }
        Charset charset = request.getCharacterEncoding() == null
                ? StandardCharsets.UTF_8
                : Charset.forName(request.getCharacterEncoding());
        return new String(buf, charset);
    }
}
