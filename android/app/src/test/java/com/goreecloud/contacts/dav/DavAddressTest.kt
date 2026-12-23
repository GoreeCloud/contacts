package com.goreecloud.contacts.dav

import java.io.File
import java.net.URI
import okhttp3.Request
import org.junit.Assert.*
import org.junit.Test

class DavAddressTest {
    private val origin=URI("https://carddav.example")
    private fun use(h:String)=DavAddress.path(origin,"/fixture/",h)
    private val rows:List<List<String>> by lazy {
        val name="web/src/address-vectors.txt"
        val file=generateSequence(File("").absoluteFile){it.parentFile}.map{File(it,name)}.first{it.isFile}
        file.readText().split('\n').filter{it.isNotEmpty()&&!it.startsWith("#")}.map{it.split('\t')}
    }
    @Test fun sharedExamplesGiveTheAgreedAnswer() {
        assertTrue(rows.size>55)
        for(row in rows) {
            val given=row[1]
            if(row[0]=="no") {assertThrows(given,IllegalArgumentException::class.java){use(given)};continue}
            assertEquals("ok",row[0]);assertEquals(given,row[2],use(given));assertEquals(row[2],use(row[2]));assertEquals(row[2],use("https://carddav.example"+given.trim()))
        }
    }
    @Test fun theNetworkLibrarySendsExactlyTheSameAddress() {
        for(row in rows.filter{it[0]=="ok"})assertEquals(row[2],Request.Builder().url("https://carddav.example"+row[2]).build().url.encodedPath)
    }
    @Test fun aBookWithoutANameIsShownReadably() {
        assertEquals("My friends é",DavAddress.readableName("/fixture/My%20friends%20%C3%A9/"))
    }
}
