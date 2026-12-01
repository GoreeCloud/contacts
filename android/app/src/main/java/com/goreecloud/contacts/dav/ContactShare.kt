package com.goreecloud.contacts.dav

data class ShareFields(val email:Boolean=false,val phone:Boolean=false,val org:Boolean=false)
object ContactShare {
    fun encode(card:Card,fields:ShareFields=ShareFields()):ByteArray{
        require(!card.group&&card.name.isNotBlank()){"Unsupported contact for sharing."}
        return Cards.encode(Card(name=card.name,email=if(fields.email)card.email else emptyList(),phone=if(fields.phone)card.phone else emptyList(),org=if(fields.org)card.org else ""),null).toByteArray(Charsets.UTF_8)
    }
}
