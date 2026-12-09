package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test

class CardDavOriginTest {
    @Test fun independentOrigins() {
        val a=CardDavOrigin.parse("https://one.example/")
        val b=CardDavOrigin.parse("https://two.example:8443")
        assertEquals("https://one.example",a.toASCIIString())
        assertEquals("/fixture/book/",CardDavOrigin.path(a,"/fixture/","https://one.example/fixture/book/"))
        assertEquals("/fixture/book/",CardDavOrigin.path(b,"/fixture/","/fixture/book/"))
        for(href in listOf("https://two.example/fixture/book/","//two.example/fixture/book/","/other/book/","/fixture/%2e%2e/","https://one.example:8443/fixture/book/")) {
            try { CardDavOrigin.path(a,"/fixture/",href); fail("accepted foreign or unsafe path") }
            catch(_:IllegalArgumentException) {}
        }
    }
    @Test fun missingOrUnsafeOriginRejected() {
        for(value in listOf("","http://one.example","https://user:pass@one.example","https://one.example/path","https://one.example?x=1","https://one.example#x","https://one.example:99999")) {
            try { CardDavOrigin.parse(value); fail("accepted invalid origin") }
            catch(_:IllegalArgumentException) {}
        }
    }
}
