package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class BulkImportTest{
    private fun raw(id:String)="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:$id\r\nFN:Fixture $id\r\nN:Fixture;;;;\r\nNOTE:private\r\nEND:VCARD\r\n"
    @Test fun rejectsInvalidEntireFile(){val cs=BulkImport.parse((raw("a")+"\n"+raw("b")).toByteArray());assertEquals(2,cs.size);assertTrue(cs[1].raw.contains("NOTE:private"));for(s in listOf(raw("a")+raw("a"),raw("a")+"garbage",raw("a")+"BEGIN:VCARD\n",raw("a")+raw("b").replace("FN:","KIND:group\r\nFN:"),(0..50).joinToString(""){raw(it.toString())}))assertThrows(IllegalArgumentException::class.java){BulkImport.parse(s.toByteArray())}}
    @Test fun stopsOnFailure(){val cs=BulkImport.parse(listOf("a","b","c","d").joinToString(""){raw(it)}.toByteArray());val existing=listOf(Card(uid="a"));assertEquals(3,BulkImport.plan(cs,existing).ready.size);val attempted=mutableListOf<String>();val r=BulkImport.execute(cs,existing){attempted.add(it.uid);if(it.uid=="c")error("timeout")};assertEquals(listOf("b","c"),attempted);assertEquals(BatchResult(1,1,1,1),r)}
    @Test fun duplicatesNoWrites(){val cs=BulkImport.parse(raw("a").toByteArray());assertEquals(BatchResult(0,1,0,0),BulkImport.execute(cs,cs){fail("Unexpected write")})}
}
