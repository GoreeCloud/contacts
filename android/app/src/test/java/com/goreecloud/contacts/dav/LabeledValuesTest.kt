package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test

class LabeledValuesTest {
 private fun card(body:String,version:String="3.0")=Cards.parse("BEGIN:VCARD\r\nVERSION:$version\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\n"+body+"\r\nEND:VCARD\r\n")
 @Test fun labelsAndPreservation(){
   val old=card("TEL;TYPE=HOME:123\r\nTEL;TYPE=WORK:456\r\nitem1.TEL;TYPE=CELL,VOICE:789\r\nitem1.X-ABLabel:Imported\r\nEMAIL;TYPE=HOME:a@example.invalid")
   val rows=LabeledValues.rows(old,"TEL")
   assertEquals("HOME",rows[0].type);assertFalse(rows[2].editable)
   val edited=Cards.encode(old.copy(phoneEdits=listOf(rows[0].copy(value="321",type="CELL"),rows[1],rows[2],LabeledValue("555","FAX"))),old)
   assertTrue(edited.contains("TEL;TYPE=CELL:321"));assertTrue(edited.contains("TEL;TYPE=WORK:456"));assertTrue(edited.contains("item1.TEL;TYPE=CELL,VOICE:789"));assertTrue(edited.contains("item1.X-ABLabel:Imported"));assertTrue(edited.contains("EMAIL;TYPE=HOME:a@example.invalid"));assertTrue(edited.contains("TEL;TYPE=FAX:555"))
   val next=Cards.parse(edited)
   val remaining=LabeledValues.rows(next,"TEL").filter{it.type!="WORK"}
   assertFalse(Cards.encode(next.copy(phoneEdits=remaining),next).contains("TEL;TYPE=WORK:456"))
 }
 @Test fun advancedCannotBeRemovedOrRewritten(){
   val old=card("TEL;TYPE=HOME,VOICE:123\r\nTEL;TYPE=WORK:456")
   val rows=LabeledValues.rows(old,"TEL")
   assertThrows(IllegalArgumentException::class.java){Cards.encode(old.copy(phoneEdits=rows.drop(1)),old)}
   assertThrows(IllegalArgumentException::class.java){Cards.encode(old.copy(phoneEdits=rows+rows[1]),old)}
   assertThrows(IllegalArgumentException::class.java){Cards.encode(old.copy(phoneEdits=listOf(rows[0].copy(value="999"),rows[1])),old)}
 }
 @Test fun v4TextAndUri(){
   val old=card("TEL;TYPE=cell:tel:+15551234567\r\nTEL;TYPE=work;VALUE=text:456","4.0")
   val rows=LabeledValues.rows(old,"TEL")
   assertFalse(rows[0].editable);assertTrue(rows[1].editable)
   val saved=Cards.encode(old.copy(phoneEdits=listOf(rows[0],rows[1].copy(type="HOME",value="987"))),old)
   assertTrue(saved.contains("TEL;TYPE=cell:tel:+15551234567"));assertTrue(saved.contains("TEL;VALUE=text;TYPE=HOME:987"))
 }
 @Test fun newContactAndInjection(){
   val data=Card(name="Fixture",phoneEdits=listOf(LabeledValue("123","CELL")),emailEdits=listOf(LabeledValue("test@example.invalid","WORK")))
   val raw=Cards.encode(data,null)
   assertTrue(raw.contains("TEL;TYPE=CELL:123"));assertTrue(raw.contains("EMAIL;TYPE=WORK:test@example.invalid"))
   assertThrows(IllegalArgumentException::class.java){Cards.encode(data.copy(phoneEdits=listOf(LabeledValue("123\nFN:fake","CELL"))),null)}
 }
}
