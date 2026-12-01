package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class StructuredNameTest {
 private fun card(n:String)=Cards.parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:fixture\r\nFN:Display\r\n"+n+"\r\nEND:VCARD\r\n")
 @Test fun escapedComponentsAndDisplay(){
  val old=card("N:Doe\\;Smith;Jane;A.;Dr.;Jr.")
  val parts=StructuredName.parse(old.raw)!!
  assertEquals("Doe;Smith",parts.family)
  assertEquals("Dr. Jane A. Doe;Smith Jr.",StructuredName.display(parts))
  val changed=Cards.encode(old.copy(nameEdit=parts.copy(given="Janet")),old)
  assertEquals("Janet",StructuredName.parse(changed)!!.given)
  assertEquals("Display",Cards.parse(changed).name)
  assertEquals(parts,StructuredName.parse(Cards.encode(old.copy(name="Other"),old)))
 }
 @Test fun newAndAdvancedNames(){
  val parts=NameParts(family="Example",given="Alice")
  val raw=Cards.encode(Card(name=StructuredName.display(parts),nameEdit=parts),null)
  assertEquals(1,Cards.lines(raw).count{Cards.key(it)=="N"})
  assertEquals(parts,StructuredName.parse(raw))
  val old=card("N:One,Two;Alice;;;")
  assertNull(StructuredName.parse(old.raw))
  assertThrows(IllegalArgumentException::class.java){Cards.encode(old.copy(nameEdit=parts),old)}
  assertTrue(Cards.lines(Cards.encode(old.copy(name="Other"),old)).contains("N:One,Two;Alice;;;"))
  assertThrows(IllegalArgumentException::class.java){StructuredName.encode("",parts.copy(given="Alice\nFN:fake"))}
 }
 @Test fun preferredFieldsBothVersions(){
  val old=card("N:Example;Alice;;;\r\nTEL;TYPE=WORK:123\r\nTEL;TYPE=CELL,PREF:456\r\nEMAIL;TYPE=HOME:a@example.invalid")
  assertEquals("456",ContactPresentation.primaryLine(old))
  val rows=LabeledValues.rows(old,"TEL")
  assertTrue(rows[1].preferred);assertTrue(rows[1].editable)
  val raw=Cards.encode(old.copy(phoneEdits=listOf(rows[0].copy(preferred=true),rows[1].copy(preferred=false))),old)
  assertTrue(raw.contains("TEL;TYPE=WORK,PREF:123"));assertTrue(raw.contains("TEL;TYPE=CELL:456"))
  val v4=Cards.parse(old.raw.replace("VERSION:3.0","VERSION:4.0").replace("TEL;TYPE=WORK:123","TEL;VALUE=text;TYPE=WORK;PREF=1:123"))
  val v4rows=LabeledValues.rows(v4,"TEL")
  assertTrue(v4rows[0].preferred);assertTrue(v4rows[0].editable)
  assertFalse(v4rows[1].editable)
  assertTrue(Cards.encode(v4.copy(phoneEdits=listOf(v4rows[0].copy(preferred=false),v4rows[1])),v4).contains("TEL;VALUE=text;TYPE=WORK:123"))
 }
}
