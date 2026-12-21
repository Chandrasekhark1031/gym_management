package com.fitbro.gymmanagement.app;

import org.junit.Test;

import static org.junit.Assert.*;

public class UrlPolicyTest {
    @Test public void useVerifiedCanonicalOriginRatherThanRetiredRedirect() {
        assertEquals("https://fitbro-gym-management-new.chandraaa-6049.chatgpt.site/", UrlPolicy.HOME);
        assertTrue(UrlPolicy.trusted(UrlPolicy.HOME));
        assertFalse(UrlPolicy.trusted("https://fitbro-gym-management.chandra2001ks.chatgpt.site/"));
    }

    @Test public void launchUsesTheTrustedSpaShellAndOneTimeLoginFragment() {
        assertEquals(UrlPolicy.ORIGIN + "/login", UrlPolicy.LOGIN);
        assertEquals(UrlPolicy.HOME + "#fitbro-app-login", UrlPolicy.LOGIN_START);
        assertTrue(UrlPolicy.trusted(UrlPolicy.LOGIN));
        assertTrue(UrlPolicy.trusted(UrlPolicy.LOGIN_START));
    }

    @Test public void fitBroRoutesRemainOnTheirOriginalOrigin() {
        for (String route : new String[]{"/", "/login", "/owner/register",
                "/customer/login", "/dashboard", "/customer/dashboard",
                "/api/sites/session", "/customers/123?tab=payments", "/#features"}) {
            assertTrue(route, UrlPolicy.trusted(UrlPolicy.ORIGIN + route));
        }
        assertTrue(UrlPolicy.trusted(UrlPolicy.ORIGIN + ":443/"));
    }

    @Test public void rejectInsecureAndLookalikeOrigins() {
        for (String candidate : new String[]{
                null, "", "http://fitbro-gym-management-new.chandraaa-6049.chatgpt.site/",
                UrlPolicy.ORIGIN + ".example.com/",
                UrlPolicy.ORIGIN + ":8443/",
                UrlPolicy.ORIGIN + "@example.com/",
                "https://evil@" + UrlPolicy.ORIGIN.substring(8) + "/",
                "https://example.com/?" + UrlPolicy.ORIGIN,
                "file:///etc/passwd", "content://other.app/private", "javascript:alert(1)",
                "intent://evil", "data:text/html,hi", "about:blank"
        }) assertFalse(candidate, UrlPolicy.trusted(candidate));
    }

    @Test public void onlyStandardUserInitiatedExternalSchemesAreEligible() {
        assertTrue(UrlPolicy.externalLink("https://example.com/"));
        assertTrue(UrlPolicy.externalLink("mailto:help@example.com"));
        assertTrue(UrlPolicy.externalLink("tel:+919876543210"));
        assertFalse(UrlPolicy.externalLink("http://example.com"));
        assertFalse(UrlPolicy.externalLink("https://name@other.example"));
        assertFalse(UrlPolicy.externalLink("intent://other.app"));
    }
}
