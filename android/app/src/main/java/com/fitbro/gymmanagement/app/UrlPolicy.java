package com.fitbro.gymmanagement.app;

import java.net.URI;

/** The current canonical HTTPS origin of FitBro; the retired host redirects here. */
final class UrlPolicy {
    static final String ORIGIN = "https://fitbro-gym-management.chandra2001ks.chatgpt.site";
    static final String HOME = ORIGIN + "/";
    private static final String HOST = URI.create(ORIGIN).getHost();

    private UrlPolicy() {}

    static boolean trusted(String candidate) {
        try {
            URI url = URI.create(candidate);
            return "https".equalsIgnoreCase(url.getScheme())
                    && HOST.equalsIgnoreCase(url.getHost())
                    && url.getRawUserInfo() == null
                    && (url.getPort() == -1 || url.getPort() == 443);
        } catch (IllegalArgumentException | NullPointerException e) {
            return false;
        }
    }

    static boolean externalLink(String candidate) {
        try {
            URI url = URI.create(candidate);
            if ("https".equalsIgnoreCase(url.getScheme())) {
                return url.getHost() != null && url.getRawUserInfo() == null;
            }
            return "mailto".equalsIgnoreCase(url.getScheme())
                    || "tel".equalsIgnoreCase(url.getScheme());
        } catch (IllegalArgumentException | NullPointerException e) {
            return false;
        }
    }
}
