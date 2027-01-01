package com.goreecloud.contacts.dav

import org.w3c.dom.Element

/** Validate snapshot identity before any rows can reach UI or mutation preflight. */
internal object DavSnapshot {
    private const val DAV="DAV:"
    fun children(node:Element,ns:String,k:String):List<Element> =
        (0 until node.childNodes.length).mapNotNull{node.childNodes.item(it) as? Element}
            .filter{it.namespaceURI==ns&&it.localName==k}
    private val success=Regex("HTTP/1\\.[01] 200(?: [^\\r\\n]*)?")
    private val notFound=Regex("HTTP/1\\.[01] 404(?: [^\\r\\n]*)?")
    /** [gone] collects contacts that the server no longer has. Without it, such an answer is refused like every other incomplete one. */
    fun rows(root:Element,gone:MutableSet<String>?=null,resolvePath:(String)->String):List<Pair<String,Element>> {
        val seen=mutableSetOf<String>()
        return children(root,DAV,"response").mapNotNull { row ->
            val hrefs=children(row,DAV,"href");val said=children(row,DAV,"status")
            val missing=gone!=null&&said.size==1&&notFound.matches(said.single().textContent.trim())&&children(row,DAV,"propstat").isEmpty()
            require(hrefs.size==1&&(said.isEmpty()||missing)){"Incomplete CardDAV multistatus."}
            val href=resolvePath(hrefs.single().textContent)
            require(seen.add(href)){"Duplicate CardDAV resource response."}
            if(missing){gone?.add(href);return@mapNotNull null}
            val successful=children(row,DAV,"propstat").filter { p ->
                val statuses=children(p,DAV,"status")
                statuses.size==1&&success.matches(statuses.single().textContent.trim())
            }
            require(successful.size==1){"Incomplete or ambiguous CardDAV multistatus."}
            val props=children(successful.single(),DAV,"prop")
            require(props.size==1){"Incomplete CardDAV multistatus."}
            val prop=props.single()
            val keys=mutableSetOf<Pair<String?,String?>>()
            for(i in 0 until prop.childNodes.length) {
                val field=prop.childNodes.item(i) as? Element ?: continue
                require(keys.add(field.namespaceURI to field.localName)){"Duplicate CardDAV property."}
            }
            href to prop
        }
    }
}
