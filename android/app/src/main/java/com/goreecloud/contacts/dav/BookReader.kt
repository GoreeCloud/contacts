package com.goreecloud.contacts.dav

import org.w3c.dom.Element

/**
 * Reads address books in two steps, like the web app (dav.js). A server always sends whole contacts, photos included,
 * and one answer may hold at most 16 MiB. So first only the version and the size of every contact are read, then the
 * contacts that are new or changed, in parts.
 */
internal class BookReader(private val ask:(method:String,path:String,body:String,depth:String,gone:MutableSet<String>?)->List<Pair<String,Element>>) {
    fun versions(book:String):Map<String,Version> {
        val now=LinkedHashMap<String,Version>()
        for((href,p) in ask("PROPFIND",book,VERSIONS,"1",null)) {
            if(href==book)continue
            require(href.startsWith(book)){"Out-of-book response."}
            val etag=prop(p,DAV,"getetag")?.textContent
            require(!etag.isNullOrEmpty()){"Missing revision."}
            val size=prop(p,DAV,"getcontentlength")?.textContent.orEmpty()
            now[href]=Version(etag,if(size.matches(Regex("[0-9]{1,10}")))size.toLong() else UNKNOWN_SIZE)
        }
        return now
    }

    /** Part by part. Null for a contact that was deleted in between. One that is left out in silence is a fault and never counts as deleted. */
    fun cards(wanted:Map<String,Version>):Sequence<Map<String,Clash?>> = sequence {
        for((book,list) in wanted.entries.groupBy{it.key.substring(0,it.key.lastIndexOf('/')+1)})for(part in parts(list.map{it.key to it.value.size})) {
            val asked=part.toMutableSet();val gone=mutableSetOf<String>();val found=LinkedHashMap<String,Clash?>()
            for((href,p) in ask("REPORT",book,these(part),"0",gone)) {
                val raw=prop(p,CARDDAV,"address-data")?.textContent;val etag=prop(p,DAV,"getetag")?.textContent
                require(!raw.isNullOrEmpty()&&!etag.isNullOrEmpty()&&asked.remove(href)){"Incomplete contact response."}
                found[href]=Clash(raw,etag)
            }
            require(asked.all{it in gone}){"Incomplete contact response."}
            asked.forEach{found[it]=null};yield(found)
        }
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
