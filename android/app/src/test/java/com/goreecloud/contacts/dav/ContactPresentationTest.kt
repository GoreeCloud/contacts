package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class ContactPresentationTest {
 @Test fun bookLabelsAndOptionalFields(){
   assertEquals("businesses",ContactPresentation.bookLabel("goreecloud/businesses"))
   assertEquals("Family",ContactPresentation.bookLabel("Family"))
   assertEquals("Address book",ContactPresentation.bookLabel("/"))
   assertFalse(ContactPresentation.hasProfile(Card()))
   assertTrue(ContactPresentation.hasProfile(Card(birthday="2000-01-01")))
   assertTrue(ContactPresentation.hasProfile(Card(websites=listOf("https://example.invalid"))))
 }

 @Test fun directoryPresentation(){
   assertEquals("E",ContactPresentation.section("Élodie Example"))
   assertEquals("#",ContactPresentation.section("123"))
   assertEquals("李",ContactPresentation.section("李明"))
   assertEquals("ÉE",ContactPresentation.initials("  Élodie Example "))
   assertEquals("?",ContactPresentation.initials(""))
   assertEquals("1234567",ContactPresentation.primaryLine(Card(phone=listOf("1234567"),email=listOf("a@b.invalid"))))
   assertEquals("2 members",ContactPresentation.primaryLine(Card(group=true,members=listOf("a","b"))))
 }
 @Test fun jumpIndexUsesVisibleOrderAndFirstOccurrence(){
   val cards=listOf(Card(name="Élodie"),Card(name="Evan"),Card(name="Zoe"),Card(name="123"),Card(name="李明"),Card(name="9"))
   assertEquals(listOf("E" to 0,"Z" to 2,"#" to 3,"李" to 4),ContactPresentation.sectionStarts(cards,"name").toList())
   assertEquals(listOf("#" to 0,"李" to 1,"Z" to 3,"E" to 4),ContactPresentation.sectionStarts(cards.reversed(),"reverse").toList())
   assertTrue(ContactPresentation.sectionStarts(cards,"org").isEmpty())
   assertTrue(ContactPresentation.sectionStarts(emptyList(),"name").isEmpty())
 }
 @Test fun restrictedDialTargets(){
   assertEquals("+15551234567",ContactPresentation.dialNumber("tel:+1 (555) 123-4567"))
   for(s in listOf("*123#","tel:123;ext=4","123,456","https://example.invalid","12","123\n456"))assertNull(ContactPresentation.dialNumber(s))
 }
 @Test fun restrictedEmailTargets(){
   assertEquals("a+b@example.invalid",ContactPresentation.emailAddress("mailto:a+b@example.invalid"))
   for(s in listOf("a@example.invalid?body=secret","a@example.invalid,b@example.invalid","a@example.invalid\n","https://example.invalid")) {
     assertNull(ContactPresentation.emailAddress(s))
   }
 }
}
