package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test
import javax.xml.parsers.DocumentBuilderFactory
import org.xml.sax.InputSource
import java.io.StringReader
import java.net.URI

class DavSnapshotTest {
    private val origin=URI("https://fixture.example")
    private fun rows(body:String)=DavSnapshot.rows(
        DocumentBuilderFactory.newInstance().apply{isNamespaceAware=true}.newDocumentBuilder()
            .parse(InputSource(StringReader("<d:multistatus xmlns:d='DAV:'>$body</d:multistatus>"))).documentElement
    ){CardDavOrigin.path(origin,"/fixture/",it)}
    private fun props(status:String="HTTP/1.1 200 OK",fields:String="<d:getetag>revision</d:getetag>")=
        "<d:propstat><d:prop>$fields</d:prop><d:status>$status</d:status></d:propstat>"
    private fun row(href:String,body:String=props())="<d:response><d:href>$href</d:href>$body</d:response>"
    @Test fun validAndEmpty(){
        assertTrue(rows("").isEmpty())
        assertEquals(2,rows(row("/fixture/book/a.vcf")+row("/fixture/book/b.vcf")).size)
    }
    @Test fun duplicateCanonicalResource(){
        assertThrows(IllegalArgumentException::class.java){rows(row("/fixture/book/a.vcf")+row("https://fixture.example/fixture/book/a.vcf"))}
    }
    @Test fun malformedOrAmbiguous(){
        assertThrows(IllegalArgumentException::class.java){rows(row("/fixture/book/a.vcf",props("HTTP/1.1 500 Error 200")))}
        assertThrows(IllegalArgumentException::class.java){rows(row("/fixture/book/a.vcf",props()+props()))}
        assertThrows(IllegalArgumentException::class.java){rows(row("/fixture/book/a.vcf",props()+"<d:status>HTTP/1.1 403 Forbidden</d:status>"))}
        assertThrows(IllegalArgumentException::class.java){rows(row("/fixture/book/a.vcf",props(fields="<d:getetag/><d:getetag/>")))}
    }
}
