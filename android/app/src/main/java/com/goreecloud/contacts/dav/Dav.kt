package com.goreecloud.contacts.dav

import okhttp3.*
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.MediaType.Companion.toMediaType
import java.net.URI
import java.util.concurrent.TimeUnit
import javax.xml.parsers.DocumentBuilderFactory
import org.w3c.dom.Element
import org.w3c.dom.Node
import java.io.ByteArrayInputStream

data class Book(val href:String,val name:String,val writable:Boolean=true)
class RevisionConflict:IllegalStateException("The contact changed in DAV.")
internal object CardDavOrigin {
    fun parse(value:String):URI {
        val u=runCatching{URI(value.trim())}.getOrNull()
        require(u!=null && u.scheme=="https" && !u.host.isNullOrEmpty() &&
            u.rawUserInfo==null && u.rawQuery==null && u.rawFragment==null &&
            (u.rawPath==""||u.rawPath=="/") && (u.port==-1||u.port in 1..65535)) {
            "DAV address must be an HTTPS origin without a path or credentials."
        }
        return URI("https",null,u.host,u.port,null,null,null)
    }
    fun path(origin:URI,root:String,href:String):String = DavAddress.path(origin,root,href)
}
class Dav(server:String,user:String,password:String):Remote {
    private val origin=CardDavOrigin.parse(server)
    override val serverOrigin:String=origin.toASCIIString()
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
        val call=http.newCall(b.build())
        try{call.execute()}catch(e:java.io.IOException){throw silent(e)}.use { r->
            when(r.code){
                412->throw RevisionConflict()
                401->throw SignedOut()
                // Somebody who is gone already needs no deleting.
                404->if(method=="DELETE")return byteArrayOf() else throw Refused("GoreeCloud DAV refused this (404).")
                403->throw Refused("GoreeCloud DAV does not allow this.")
                409->throw Refused("GoreeCloud DAV already has this contact under another name.")
                413->throw Refused("This contact is too large for GoreeCloud DAV. A smaller photo helps.")
                507->throw Refused("Your space at GoreeCloud DAV is full.")
                400,405,415->throw Refused("GoreeCloud DAV refused this (${r.code}).")
            }
            if(r.code>=500||r.code==429)throw NotAnswering("GoreeCloud DAV could not do this (${r.code}).")
            if(!r.isSuccessful)throw IllegalStateException("GoreeCloud DAV gave an answer that Contacts does not know (${r.code}).")
            require(method !in setOf("PROPFIND","REPORT")||r.code==207){"Expected CardDAV multistatus."}
            val source=r.body?.source()?:return byteArrayOf()
            val buffer=okio.Buffer();val max=16L*1024*1024
            while(true){val n=try{source.read(buffer,8192)}catch(e:java.io.IOException){throw silent(e)};if(n<0)break;require(buffer.size<=max){"Response exceeds limit."}}
            return buffer.readByteArray()
        }
    }
    /** A certificate that doesn't fit is not the same as no connection, and must not look like it. */
    private fun silent(e:java.io.IOException):Exception {
        val unsafe=e is javax.net.ssl.SSLPeerUnverifiedException||generateSequence<Throwable>(e){it.cause}.any{it is java.security.cert.CertificateException}
        return if(unsafe)IllegalStateException("The connection to GoreeCloud DAV is not safe, so nothing was sent.",e) else NotAnswering("Can't reach GoreeCloud DAV. Check your connection.",lost=true,cause=e)
    }
    private val dav="DAV:"
    private val carddav="urn:ietf:params:xml:ns:carddav"
    private fun prop(n:Element,ns:String,k:String)=DavSnapshot.children(n,ns,k).firstOrNull()
    private fun xml(method:String,p:String,body:String,depth:String="1",gone:MutableSet<String>?=null):List<Pair<String,Element>> {
        val data=req(method,p,body,mapOf("Depth" to depth))
        val f=DocumentBuilderFactory.newInstance();f.isNamespaceAware=true;f.isExpandEntityReferences=false
        val decoded=data.toString(Charsets.UTF_8)
        require(!decoded.contains('\u0000')&&!Regex("<!\\s*(DOCTYPE|ENTITY)",RegexOption.IGNORE_CASE).containsMatchIn(decoded)){"Unsupported XML declaration."}
        val builder=f.newDocumentBuilder()
        builder.setEntityResolver { _, _ -> throw org.xml.sax.SAXException("External entities forbidden") }
        val doc=builder.parse(org.xml.sax.InputSource(java.io.StringReader(decoded)))
        require(doc.documentElement.namespaceURI==dav&&doc.documentElement.localName=="multistatus"){"Invalid CardDAV multistatus."}
        return DavSnapshot.rows(doc.documentElement,gone,::path)
    }
    /** A server that does not say what is allowed is asked by trying. One that does is believed, so that nobody fills in a form that can't be saved. */
    private fun mayWrite(p:Element):Boolean {
        val set=prop(p,dav,"current-user-privilege-set")?:return true
        return DavSnapshot.children(set,dav,"privilege").any{x->listOf("all","write","write-content").any{prop(x,dav,it)!=null}}
    }
    override fun books()=xml("PROPFIND",root,"""<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/></d:prop></d:propfind>""")
        .filter{prop(it.second,dav,"resourcetype")?.let{t->prop(t,carddav,"addressbook")}!=null}
        .map{Book(it.first,prop(it.second,dav,"displayname")?.textContent?.ifBlank{null}?:DavAddress.readableName(it.first),mayWrite(it.second))}.sortedWith(compareBy({it.name.lowercase()},{it.href}))
    private val reader=BookReader(::xml)
    override fun stop()=http.dispatcher.cancelAll()
    override fun versions(book:String)=reader.versions(book)
    override fun cards(wanted:Map<String,Version>)=reader.cards(wanted)
    private fun safe(etag:String)=etag.also{require(it.matches(Regex("\"[^\"\\r\\n]+\""))){"Missing safe revision."}}
    override fun write(href:String,raw:String,etag:String?){
        require(!href.endsWith("/"));req("PUT",href,raw,if(etag==null)mapOf("If-None-Match" to "*") else mapOf("If-Match" to safe(etag)),"text/vcard; charset=utf-8")
    }
    override fun remove(href:String,etag:String){require(!href.endsWith("/"));req("DELETE",href,null,mapOf("If-Match" to safe(etag)))}
}
