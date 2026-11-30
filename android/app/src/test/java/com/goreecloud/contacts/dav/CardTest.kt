package com.goreecloud.contacts.dav
import org.junit.Test
import org.junit.Assert.*
class CardTest {
 @Test fun groups(){val g=Cards.parse(Cards.encode(Card(name="Family\nFN:fake",group=true,members=listOf("abc","abc")),null));assertTrue(g.group);assertEquals("Family\nFN:fake",g.name);assertEquals(listOf("abc"),g.members)}
 @Test fun preservation(){val old=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:x\r\nFN:Old\r\nN:Old;;;;\r\nTEL;TYPE=HOME:123\r\nX-CUSTOM:keep\r\nEND:VCARD\r\n");val raw=Cards.encode(old.copy(name="New"),old);assertTrue(raw.contains("TEL;TYPE=HOME:123"));assertTrue(raw.contains("X-CUSTOM:keep"));assertEquals("New",Cards.parse(raw).name)}
 @Test fun folding(){val name="é".repeat(100);assertEquals(name,Cards.parse(Cards.encode(Card(name=name),null)).name)}
}
