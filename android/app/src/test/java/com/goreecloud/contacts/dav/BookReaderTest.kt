package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test
import org.xml.sax.InputSource
import java.io.StringReader
import java.net.URI
import javax.xml.parsers.DocumentBuilderFactory

class BookReaderTest {
    private val book="/fixture/book/"
    /** A pretend server behind the two questions of the reader. Everybody is invented. */
    private inner class Server {
        val cards=linkedMapOf<String,Pair<String,String>>();val asked=mutableListOf<List<String>>()
        var between:()->Unit={};var silent:String?=null
        fun put(id:String,version:Int,name:String="Ann"){cards["$book$id.vcf"]="\"$version\"" to "BEGIN:VCARD\r\nVERSION:3.0\r\nUID:$id\r\nFN:$name\r\nEND:VCARD\r\n"}
        private fun row(href:String,props:String)="<d:response><d:href>$href</d:href><d:propstat><d:prop>$props</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>"
        private fun rows(body:String,gone:MutableSet<String>?)=DavSnapshot.rows(
            DocumentBuilderFactory.newInstance().apply{isNamespaceAware=true}.newDocumentBuilder()
                .parse(InputSource(StringReader("<d:multistatus xmlns:d='DAV:' xmlns:c='urn:ietf:params:xml:ns:carddav'>$body</d:multistatus>"))).documentElement,gone
        ){CardDavOrigin.path(URI("https://fixture.example"),"/fixture/",it)}
        val reader=BookReader{method,_,body,depth,gone->
            if(method=="PROPFIND") {
                assertEquals("1",depth)
                rows(row(book,"")+cards.entries.joinToString(""){(h,c)->row(h,"<d:getetag>${c.first}</d:getetag><d:getcontentlength>${c.second.length}</d:getcontentlength>")},gone).also{between()}
            } else {
                assertEquals("REPORT",method)
                val hrefs=Regex("<d:href>([^<]+)").findAll(body).map{it.groupValues[1]}.toList()
                asked.add(hrefs.map{it.removePrefix(book).removeSuffix(".vcf")})
                rows(hrefs.filter{it!=silent}.joinToString(""){h->cards[h]?.let{row(h,"<d:getetag>${it.first}</d:getetag><c:address-data>${it.second.replace("\r","&#13;")}</c:address-data>")}
                    ?:"<d:response><d:href>$h</d:href><d:status>HTTP/1.1 404 Not Found</d:status></d:response>"},gone)
            }
        }
        fun names()=reader.list(book).map{"${it.uid} ${it.name} ${it.etag}"}
    }
    @Test fun onlyNewAndChangedContactsAreSentAgain(){
        val s=Server();s.put("a",1);s.put("b",1)
        assertEquals(listOf("a Ann \"1\"","b Ann \"1\""),s.names())
        s.put("b",2,"Ben");s.put("c",1,"Cleo")
        assertEquals(listOf("a Ann \"1\"","b Ben \"2\"","c Cleo \"1\""),s.names())
        s.cards.remove("${book}a.vcf")
        assertEquals(listOf("b Ben \"2\"","c Cleo \"1\""),s.names())
        assertEquals(listOf(listOf("a","b"),listOf("b","c")),s.asked)
    }
    @Test fun aDeletionWhileReadingStartsAgain(){
        val s=Server();s.put("a",1);s.put("b",1);var once=true
        s.between={if(once){once=false;s.cards.remove("${book}a.vcf");s.put("c",1)}}
        assertEquals(listOf("b Ann \"1\"","c Ann \"1\""),s.names())
        assertEquals(listOf(listOf("a","b"),listOf("c")),s.asked)
    }
    @Test fun nobodyIsLeftOutInSilence(){
        val s=Server();s.put("a",1);s.put("b",1);s.silent="${book}b.vcf"
        assertThrows(IllegalArgumentException::class.java){s.reader.list(book)}
    }
    @Test fun aBookThatNeverRestsIsRefused(){
        val s=Server();var n=0;s.put("x",1);s.between={s.cards.clear();s.put("x${n++}",1)}
        assertThrows(IllegalStateException::class.java){s.reader.list(book)}
    }
    @Test fun aMissingContactCountsOnlyAsAPlain404(){
        val s=Server();s.put("a",1);assertEquals(1,s.names().size)
        for(status in listOf("HTTP/1.1 403 Forbidden","HTTP/1.1 500 Error 404")) {
            val body="<d:multistatus xmlns:d='DAV:'><d:response><d:href>/fixture/book/a.vcf</d:href><d:status>$status</d:status></d:response></d:multistatus>"
            val root=DocumentBuilderFactory.newInstance().apply{isNamespaceAware=true}.newDocumentBuilder().parse(InputSource(StringReader(body))).documentElement
            assertThrows(IllegalArgumentException::class.java){DavSnapshot.rows(root,mutableSetOf()){it}}
        }
    }
    @Test fun partsFitThroughTheGateway(){
        val people=List(100){"$book$it.vcf" to 700L*1024};val all=BookReader.parts(people)
        assertEquals(people.map{it.first},all.flatten())
        assertTrue(all.all{it.size*700L*1024<=BookReader.PART_BYTES})
        assertEquals(emptyList<List<String>>(),BookReader.parts(emptyList()))
        assertEquals(listOf(listOf("/a"),listOf("/b")),BookReader.parts(listOf("/a" to BookReader.PART_BYTES*2,"/b" to 1L)))
        val long=BookReader.parts(List(900){book+"%20".repeat(80)+it to 1L})
        assertTrue(long.size>1&&long.all{BookReader.these(it).length<64*1024})
    }
    @Test fun theRequestsAreThoseOfTheWebApp(){
        val web=java.io.File("../../web/src/dav.js").readText()
        assertTrue(web.contains("VERSIONS='${BookReader.VERSIONS}'"))
        assertTrue(web.contains("'"+BookReader.these(emptyList()).removeSuffix("</c:addressbook-multiget>")+"'"))
    }
}
