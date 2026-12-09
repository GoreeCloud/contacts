package com.goreecloud.contacts.dav

import okhttp3.*
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import java.net.URI
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.xml.parsers.DocumentBuilderFactory
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.ByteArrayInputStream

data class Book(val href:String,val name:String)
class RevisionConflict:IllegalStateException("Contact changed elsewhere. Refresh before editing.")
internal object CardDavOrigin {
    fun parse(value:String):URI {
        val u=runCatching{URI(value.trim())}.getOrNull()
        require(u!=null && u.scheme=="https" && !u.host.isNullOrEmpty() &&
            u.rawUserInfo==null && u.rawQuery==null && u.rawFragment==null &&
            (u.rawPath==""||u.rawPath=="/") && (u.port==-1||u.port in 1..65535)) {
            "CardDAV server must be an HTTPS origin without a path or credentials."
        }
        return URI("https",null,u.host,u.port,null,null,null)
    }
    fun path(origin:URI,root:String,href:String):String {
        val u=origin.resolve(href)
        val p=u.rawPath ?: error("Unsafe CardDAV path.")
        require(u.scheme=="https"&&u.rawAuthority==origin.rawAuthority&&u.rawUserInfo==null&&u.rawQuery==null&&u.rawFragment==null&&p.startsWith(root)&&p.matches(Regex("/[A-Za-z0-9_.-]+/(?:[A-Za-z0-9_.-]+/(?:[A-Za-z0-9_.-]+)?)?"))&&p.split('/').none{it=="."||it==".."}){"Unsafe CardDAV path."}
        return p
    }
}
class Dav(server:String,user:String,password:String) {
    private val origin=CardDavOrigin.parse(server)
    val serverOrigin:String=origin.toASCIIString()
    private val host=serverOrigin
    private val root="/$user/"
    private val auth=Credentials.basic(user,password,Charsets.UTF_8)
    private val http=OkHttpClient.Builder().followRedirects(false).followSslRedirects(false).callTimeout(30,TimeUnit.SECONDS).build()
    init { require(user.matches(Regex("[A-Za-z0-9_.-]{1,80}"))&&user!="."&&user!=".."){"Unsupported username."} }
    private fun path(h:String):String = CardDavOrigin.path(origin,root,h)
    private fun req(method:String,p:String,body:String?=null,headers:Map<String,String> = emptyMap(),contentType:String="application/xml; charset=utf-8"):ByteArray {
        val b=Request.Builder().url(host+path(p)).header("Authorization",auth).header("Cache-Control","no-store")
        headers.forEach{(k,v)->b.header(k,v)}
        b.method(method,body?.toRequestBody(contentType.toMediaType()))
        http.newCall(b.build()).execute().use { r->
            if(r.code==412)throw RevisionConflict()
            if(!r.isSuccessful)throw IllegalStateException(when(r.code){401->"Sign-in failed. Check credentials.";else->"CardDAV request failed (${r.code})."})
            val source=r.body?.source()?:return byteArrayOf()
            val buffer=okio.Buffer();val max=16L*1024*1024
            while(true){val n=source.read(buffer,8192);if(n<0)break;require(buffer.size<=max){"Response exceeds limit."}}
            return buffer.readByteArray()
        }
    }
    private val dav="DAV:"
    private val carddav="urn:ietf:params:xml:ns:carddav"
    private fun prop(n:Element,ns:String,k:String)=(n.getElementsByTagNameNS(ns,k).item(0) as? Element)
    private fun xml(method:String,p:String,body:String):List<Pair<String,Element>> {
        val data=req(method,p,body,mapOf("Depth" to "1"))
        val f=DocumentBuilderFactory.newInstance();f.isNamespaceAware=true;f.isExpandEntityReferences=false
        val decoded=data.toString(Charsets.UTF_8)
        require(!decoded.contains('\u0000')&&!Regex("<!\\s*(DOCTYPE|ENTITY)",RegexOption.IGNORE_CASE).containsMatchIn(decoded)){"Unsupported XML declaration."}
        val builder=f.newDocumentBuilder()
        builder.setEntityResolver { _, _ -> throw org.xml.sax.SAXException("External entities forbidden") }
        val doc=builder.parse(org.xml.sax.InputSource(java.io.StringReader(decoded)))
        require(doc.documentElement.namespaceURI==dav&&doc.documentElement.localName=="multistatus"){"Invalid CardDAV multistatus."}
        val nodes=doc.getElementsByTagNameNS(dav,"response")
        return (0 until nodes.length).mapNotNull{i->
            val n=nodes.item(i) as Element
            val h=path(prop(n,dav,"href")?.textContent?:error("Missing resource path."))
            val props=n.getElementsByTagNameNS(dav,"propstat")
            val ok=(0 until props.length).map{props.item(it) as Element}.firstOrNull{Regex("\\b200\\b").containsMatchIn(prop(it,dav,"status")?.textContent.orEmpty())}
            h to requireNotNull(ok){"Incomplete CardDAV multistatus."}
        }
    }
    fun books()=xml("PROPFIND",root,"""<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/></d:prop></d:propfind>""").filter{prop(it.second,carddav,"addressbook")!=null}.map{Book(it.first,prop(it.second,dav,"displayname")?.textContent?:it.first)}
    fun createBook(name:String):String {
        require(name.isNotBlank()&&name.length<=120){"Enter an address book name."}
        val p=root+UUID.randomUUID()+"/"
        val n=name.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;")
        req("MKCOL",p,"""<d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>$n</d:displayname></d:prop></d:set></d:mkcol>""")
        return p
    }
    fun list(book:String)=xml("REPORT",book,"""<c:addressbook-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop><c:filter/></c:addressbook-query>""").map{(h,p)->
        require(h.startsWith(book)&&h.endsWith(".vcf")){"Out-of-book response."}
        val raw=prop(p,carddav,"address-data")?.textContent?:error("Incomplete contact response.")
        val etag=prop(p,dav,"getetag")?.textContent?:error("Missing revision.")
        Cards.parse(raw,h,etag)
    }
    private fun revision(old:Card,book:String){require(old.href.startsWith(book)&&old.etag.matches(Regex("\"[^\"\\r\\n]+\""))){"Missing safe revision."}}
    fun save(book:String,data:Card,old:Card?){
        if(old!=null)revision(old,book)
        val headers=if(old==null)mapOf("If-None-Match" to "*") else mapOf("If-Match" to old.etag)
        req("PUT",old?.href?:book+UUID.randomUUID()+".vcf",Cards.encode(data,old),headers,"text/vcard; charset=utf-8")
    }
    fun importCard(book:String,card:Card){
        val validated=CardImport.parse(card.raw.toByteArray(Charsets.UTF_8))
        CardImport.assertNew(validated,list(book))
        req("PUT",CardImport.path(book,validated.uid),validated.raw,mapOf("If-None-Match" to "*"),"text/vcard; charset=utf-8")
    }
    fun importBatch(book:String,cards:List<Card>):BatchResult{
        val existing=list(book)
        return BulkImport.execute(cards,existing){card->req("PUT",CardImport.path(book,card.uid),card.raw,mapOf("If-None-Match" to "*"),"text/vcard; charset=utf-8")}
    }
    fun restoreGroup(book:String,plan:GroupRecoveryPlan){
        val group=GroupRecovery.verify(plan,list(book))
        req("PUT",CardImport.path(book,group.uid),group.raw,mapOf("If-None-Match" to "*"),"text/vcard; charset=utf-8")
        require(GroupRecovery.confirmed(group,list(book))){"CardDAV group creation unconfirmed. Refresh before retrying."}
    }
    fun remove(book:String,old:Card){revision(old,book);require(old.href.endsWith(".vcf"));req("DELETE",old.href,null,mapOf("If-Match" to old.etag))}
}
