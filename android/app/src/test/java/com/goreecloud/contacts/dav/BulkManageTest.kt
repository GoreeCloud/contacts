package com.goreecloud.contacts.dav
import org.junit.Assert.*
import org.junit.Test
class BulkManageTest{
 private fun c(id:String,favorite:Boolean=false)=Card(uid=id,name=id,href="/book/$id.vcf",etag="\"r\"",favorite=favorite)
 @Test fun preflightRejectsStaleDuplicateAndIneligible(){
   val a=c("a");val b=c("b")
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(a,b),listOf(a,b.copy(etag="changed")),"archive")}
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(a,a),listOf(a),"favorite")}
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(a.copy(group=true)),listOf(a.copy(group=true)),"favorite")}
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(emptyList(),emptyList(),"archive")}
   assertThrows(IllegalArgumentException::class.java){val many=(1..26).map{c(it.toString())};BulkManage.plan(many,many,"archive")}
 }
 @Test fun preservesDataAndSkipsNoops(){
   val a=c("a",true);val b=c("b").copy(note="private",phone=listOf("123"));val c=c("c");val d=c("d")
   val all=listOf(a,b,c,d);val plan=BulkManage.plan(all,all,"favorite")
   assertEquals(b.copy(favorite=true),plan[1].next)
   assertEquals(listOf("b","c","d"),plan.filter{it.old!=it.next}.map{it.old.uid})
   assertTrue(BulkManage.plan(listOf(b),all,"archive").single().next.archived)
   assertFalse(BulkManage.plan(listOf(a),all,"unfavorite").single().next.favorite)
 }
 @Test fun restorePreservesArchiveStateAndRejectsWrongScope(){
   val a=c("a").copy(archived=true);val t=a.copy(trashed=true)
   assertEquals(a,BulkManage.plan(listOf(t),listOf(t),"restore").single().next)
   assertEquals(a.copy(archived=false),BulkManage.plan(listOf(a),listOf(a),"unarchive").single().next)
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(t),listOf(t),"unarchive")}
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(a),listOf(a),"favorite")}
   assertThrows(IllegalArgumentException::class.java){BulkManage.plan(listOf(t),listOf(t.copy(etag="new")),"restore")}
 }
}
