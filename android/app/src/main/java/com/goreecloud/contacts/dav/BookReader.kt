package com.goreecloud.contacts.dav

import org.w3c.dom.Element
import java.util.concurrent.ConcurrentHashMap

/**
 * Reads an address book in two steps, like the web app (dav.js). A server always sends whole contacts, photos included,
 * and one answer may hold at most 16 MiB. So first only the version and the size of every contact are read, then the
 * contacts that are new or changed, in parts. What was read is kept in memory only, as long as the connection is.
 */
internal class BookReader(private val ask:(method:String,path:String,body:String,depth:String,gone:MutableSet<String>?)->List<Pair<String,Element>>) {
    private val read=ConcurrentHashMap<String,Map<String,Card>>()
    private class Version(val etag:String,val size:Long)

    fun list(book:String):List<Card> {
        repeat(3){readOnce(book)?.let{return it}}
        error("This address book keeps changing. Try again in a moment.")
    }

    private fun readOnce(book:String):List<Card>? {
        val now=LinkedHashMap<String,Version>()
        for((href,p) in ask("PROPFIND",book,VERSIONS,"1",null)) {
            if(href==book)continue
            require(href.startsWith(book)){"Out-of-book response."}
            val etag=prop(p,DAV,"getetag")?.textContent
            require(!etag.isNullOrEmpty()){"Missing revision."}
            val size=prop(p,DAV,"getcontentlength")?.textContent.orEmpty()
            now[href]=Version(etag,if(size.matches(Regex("[0-9]{1,10}")))size.toLong() else UNKNOWN_SIZE)
        }
        val before=read[book].orEmpty()
        val held=before.filter{(href,card)->now[href]?.etag==card.etag}.toMutableMap()
        for(part in parts(now.filterKeys{it !in held}.map{(href,v)->href to v.size})) {
            val asked=part.toMutableSet();val gone=mutableSetOf<String>()
            for((href,p) in ask("REPORT",book,these(part),"0",gone)) {
                val raw=prop(p,CARDDAV,"address-data")?.textContent;val etag=prop(p,DAV,"getetag")?.textContent
                require(!raw.isNullOrEmpty()&&!etag.isNullOrEmpty()&&asked.remove(href)){"Incomplete contact response."}
                held[href]=Cards.parse(raw,href,etag)
            }
            // A contact that was deleted in between starts the list again. One that is left out in silence is a fault, so that nobody seems deleted.
            require(asked.all{it in gone}){"Incomplete contact response."}
            if(gone.isNotEmpty()){read[book]=held;return null}
        }
        val cards=LinkedHashMap<String,Card>()
        for(href in now.keys)cards[href]=held.getValue(href)
        read[book]=cards
        return cards.values.toList()
    }

    companion object {
        private const val DAV="DAV:"
        private const val CARDDAV="urn:ietf:params:xml:ns:carddav"
        const val PART_BYTES=6L*1024*1024
        const val PART_REQUEST=48*1024
        const val UNKNOWN_SIZE=1024L*1024
        const val VERSIONS="""<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/><d:getcontentlength/></d:prop></d:propfind>"""
        private fun prop(n:Element,ns:String,k:String)=DavSnapshot.children(n,ns,k).firstOrNull()
        private fun escape(s:String)=s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")
        fun these(hrefs:List<String>)="""<c:addressbook-multiget xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop>"""+
            hrefs.joinToString(""){"<d:href>"+escape(it)+"</d:href>"}+"</c:addressbook-multiget>"
        fun parts(wanted:List<Pair<String,Long>>):List<List<String>> {
            val all=mutableListOf<List<String>>();var part=mutableListOf<String>();var bytes=0L;var request=0
            for((href,size) in wanted) {
                val own=escape(href).length+17
                if(part.isNotEmpty()&&(bytes+size>PART_BYTES||request+own>PART_REQUEST)){all.add(part);part=mutableListOf();bytes=0;request=0}
                part.add(href);bytes+=size;request+=own
            }
            if(part.isNotEmpty())all.add(part)
            return all
        }
    }
}
