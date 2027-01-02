package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class BulkImportTest{
    private fun raw(id:String)="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:$id\r\nFN:Fixture $id\r\nN:Fixture;;;;\r\nNOTE:private\r\nEND:VCARD\r\n"
    @Test fun rejectsInvalidEntireFile(){val cs=BulkImport.parse((raw("a")+"\n"+raw("b")).toByteArray());assertEquals(2,cs.size);assertTrue(cs[1].raw.contains("NOTE:private"));for(s in listOf(raw("a")+raw("a"),raw("a")+"garbage",raw("a")+"BEGIN:VCARD\n",raw("a")+raw("b").replace("FN:","KIND:group\r\nFN:"),(0..50).joinToString(""){raw(it.toString())}))assertThrows(IllegalArgumentException::class.java){BulkImport.parse(s.toByteArray())}}
    @Test fun whoIsHereIsNeverAddedAgain(){val cs=BulkImport.parse(listOf("a","b","c").joinToString(""){raw(it)}.toByteArray());val plan=BulkImport.plan(cs,listOf(Card(uid="a")));assertEquals(listOf("b","c") to listOf("a"),plan.ready.map{it.uid} to plan.skipped.map{it.uid});assertTrue(BulkImport.plan(cs,cs).ready.isEmpty())}
}
