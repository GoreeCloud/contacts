package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test
import java.util.Base64

class MergeTest {
    private fun card(vararg l:String)=(listOf("BEGIN:VCARD","VERSION:3.0","UID:nora")+l+"END:VCARD").joinToString("\r\n",postfix="\r\n")
    private val name="FN:Nora Field"
    /** The web app's own answers, written by web/src/merge-cases.mjs. Everybody is invented. */
    @Test fun theSameAnswersAsTheWebApp(){
        val all=javaClass.getResource("/merge-cases.txt")!!.readText().lines().filter{it.isNotEmpty()};assertTrue(all.size>100)
        for((n,line) in all.withIndex()){
            val (base,mine,theirs,take)=line.split(' ').map{String(Base64.getDecoder().decode(it))}
            val want=line.split(' ').drop(4).map{String(Base64.getDecoder().decode(it))}
            val got=Merge.merge(base,mine,theirs,take.lines().filter{it.isNotEmpty()}.associate{it.substringBefore('\t') to if(it.endsWith("mine"))Take.MINE else Take.THEIRS})
            assertEquals("case $n",want,listOf(got.raw.orEmpty(),got.open.joinToString("\n"){listOf(it.id,it.label,it.mine,it.theirs).joinToString("\t")},got.also.joinToString("\t")))
        }
    }
    @Test fun twoSpellingsOfTheSameAreTheSame(){
        assertTrue(Merge.same(card(name,"tel;type=pref,cell:1","EMAIL;TYPE=HOME:a@example.com"),card(name,"EMAIL;type=home:a@example.com","TEL;TYPE=CELL;TYPE=PREF:1")))
        assertTrue(Merge.same(card(name,"REV:1"),card(name,"REV:2")));assertFalse(Merge.same(card(name,"TEL:1"),card(name,"TEL:2")));assertFalse(Merge.same(card(name,"TEL:1","TEL:1"),card(name,"TEL:1")))
    }
    @Test fun aDayIsToldInWordsAndNothingIsLostBeforeTheAnswer(){
        val m=Merge.merge(card(name),card(name,"BDAY:1980-03-08"),card(name,"BDAY:1981-03-08"));assertNull(m.raw)
        val q=m.open.single();assertEquals("Birthday",q.label);assertTrue(q.mine.contains("1980")&&!q.mine.contains("1980-03"));assertTrue(Merge.merge(card(name),card(name,"BDAY:1980-03-08"),card(name,"BDAY:1981-03-08"),mapOf("BDAY" to Take.MINE)).raw!!.contains("1980-03-08"))
    }
    @Test fun aSecondPersonHasEverythingExceptTheIdentifier(){val r=Merge.asNew(card(name,"TEL:1"));assertNotEquals("nora",Cards.values(r,"UID").single());assertTrue(r.contains("TEL:1"))}
}
