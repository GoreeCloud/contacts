package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class DirectoryTest {
    private val a=Card(uid="a",href="/a.vcf",name="Álvaro",org="Zoo",email=listOf("A@EXAMPLE.invalid"),phone=listOf("+1 (205) 555-0100"),note="secret")
    private val b=Card(uid="b",href="/b.vcf",name="Béa",org="Alpha",email=listOf("a@example.invalid"),phone=listOf("12055550100","12055550100"))
    private val c=Card(uid="c",href="/c.vcf",name="C")
    private val g=Card(uid="all",href="/g.vcf",name="Family",group=true,email=listOf("a@example.invalid"),members=listOf("b"))
    private val all=listOf(a,b,c,g)
    @Test fun searchAndPrivacy(){assertEquals(listOf(a),Directory.select(all,query="alvaro"));assertEquals(listOf(a,b),Directory.select(all,query="2055550100"));assertEquals(emptyList<Card>(),Directory.select(all,query="secret"));assertEquals("",Directory.phoneKey("5550100 ext 1"))}
    @Test fun scopeSortFilter(){assertEquals(listOf(b,a,c),Directory.select(all,sort="org"));assertEquals(listOf(c,b,a),Directory.select(all,sort="reverse"));assertEquals(listOf(a,b),Directory.select(all,mode="email"));assertEquals(listOf(b),Directory.select(all,scope="g:/g.vcf"));assertEquals(listOf(g),Directory.select(all,scope="groups",mode="phone"))}
    @Test fun duplicates(){assertEquals(setOf("/a.vcf","/b.vcf"),Directory.duplicates(all));assertEquals(listOf(a,b),Directory.select(all,mode="duplicates"));assertTrue(Directory.duplicates(listOf(b,g)).isEmpty())}
}
