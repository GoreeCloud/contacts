package com.goreecloud.contacts.dav

import org.junit.Assert.*
import org.junit.Test
import kotlin.random.Random

/** Syncing with a pretend DAV. Everybody is invented. The same checks as sync.test.js of the web app. */
class SyncTest {
    private val home="/owen/home/";private val club="/owen/anna~club/"
    private fun card(uid:String,name:String,vararg l:String)=(listOf("BEGIN:VCARD","VERSION:3.0","UID:$uid","FN:$name","N:$name;;;;")+l+"END:VCARD").joinToString("\r\n",postfix="\r\n")
    private enum class Cut{BEFORE,AFTER}
    /** [cut] breaks the connection before or after a change was made. */
    private inner class Fake:Remote {
        var n=0;val at=LinkedHashMap<String,Clash>();var list=listOf(Book(home,"Home"),Book(club,"Club",false));var cut:(String)->Cut?={null};val log=mutableListOf<String>();var refuse:(String)->Boolean={false};var during:()->Unit={}
        fun set(href:String,raw:String){at[href]=Clash(raw,"\"${++n}\"")}
        private fun step(m:String):Cut?{log.add(m);return cut(m).also{if(it==Cut.BEFORE)throw NotAnswering("gone",true)}}
        private fun after(c:Cut?){if(c==Cut.AFTER)throw NotAnswering("gone",true)}
        override val serverOrigin="https://dav.example";override fun stop(){}
        override fun books():List<Book>{step("books");return list}
        override fun versions(book:String):Map<String,Version>{step("versions");return at.filterKeys{it.startsWith(book)}.mapValues{Version(it.value.etag,1)}}
        override fun cards(wanted:Map<String,Version>)=wanted.keys.chunked(3).asSequence().map{step("cards");it.associateWith{h->at[h]}}
        override fun write(href:String,raw:String,etag:String?){
            val c=step("write");during();val old=at[href];if(if(etag!=null)old?.etag!=etag else old!=null)throw RevisionConflict()
            if(refuse(raw)||at.any{(h,v)->h!=href&&h.startsWith(home)&&Cards.values(v.raw,"UID")==Cards.values(raw,"UID")})throw Refused("too large");set(href,raw);after(c)
        }
        override fun remove(href:String,etag:String){val c=step("remove");val old=at[href]?:return;if(old.etag!=etag)throw RevisionConflict();at.remove(href);after(c)}
        fun names()=at.values.map{Cards.values(it.raw,"FN").single()}.sorted()
        fun raw(id:String)=at.getValue("$home$id.vcf").raw
    }
    private fun device(vault:Vault=MemoryVault())=Ledger(vault)
    private fun Ledger.names()=shown().map{it.card.name}.sorted()
    private fun Ledger.see(name:String)=shown().single{it.card.name==name}
    private fun Ledger.edit(name:String,what:(Card)->Card)=see(name).card.let{save(home,Cards.encode(what(it),it),it)}
    private fun Ledger.add(uid:String,name:String,vararg l:String)=save(home,card(uid,name,*l),null)
    private fun broken(f:()->Unit){assertThrows(NotAnswering::class.java){f()}}

    @Test fun aSecondSyncAsksForNobodyAgain(){
        val d=Fake();val l=device();repeat(8){d.set("$home$it.vcf",card("u$it","P$it"))};d.set(club+"c.vcf",card("c","Coach"));var told=0 to 0
        Sync.run(l,d){a,b->told=a to b};assertEquals(9,l.shown().size);assertEquals(9 to 9,told);assertTrue(l.see("Coach").readOnly&&!l.see("P1").readOnly);assertTrue(l.meta.last>0)
        d.log.clear();Sync.run(l,d);assertFalse("cards" in d.log)
    }
    @Test fun whatIsDoneOfflineArrivesLaterAlsoAfterARestart(){
        val d=Fake();val v=MemoryVault();var l=device(v);d.set(home+"a.vcf",card("a","Amara"));d.set(home+"b.vcf",card("b","Ben"));Sync.run(l,d)
        d.cut={Cut.BEFORE};l.add("n","New");l.edit("Amara"){it.copy(nickname="Ama")};l.remove(l.see("Ben").card);broken{Sync.run(l,d)}
        assertEquals(listOf("Amara","New"),l.names());assertEquals(3,l.waiting().size);l=device(v);assertEquals(3,l.waiting().size);assertTrue(l.see("New").waits)
        d.cut={null};Sync.run(l,d);assertEquals(listOf("Amara","New"),d.names());assertTrue(d.raw("a").contains("Ama"));assertEquals(0,l.waiting().size)
    }
    @Test fun anAnswerThatGotLostIsNotDoneTwice(){
        val d=Fake();val l=device();d.set(home+"a.vcf",card("a","Amara"));d.set(home+"b.vcf",card("b","Ben"));Sync.run(l,d);l.add("n","New");l.edit("Amara"){it.copy(nickname="Ama")}
        for(m in listOf("write","write","remove")){if(m=="remove")l.remove(l.see("Ben").card);var once=true;d.cut={if(it==m&&once){once=false;Cut.AFTER}else null};broken{Sync.run(l,d)}}
        d.cut={null};Sync.run(l,d);assertEquals(listOf("Amara","New"),d.names());assertTrue(l.shown().none{it.clash});assertEquals(0,l.waiting().size)
    }
    @Test fun aChangeDuringSendingIsSentAsWell(){
        val d=Fake();val l=device();d.set(home+"a.vcf",card("a","Amara"));Sync.run(l,d);l.edit("Amara"){it.copy(nickname="One")};var first=true
        d.during={if(first){first=false;l.edit("Amara"){it.copy(nickname="Two")}}};Sync.run(l,d);assertTrue(d.raw("a").contains("Two"));assertEquals("Two",l.see("Amara").card.nickname);assertEquals(0,l.waiting().size)
    }
    @Test fun twoDevicesArePutTogetherOrAsked(){
        val d=Fake();val a=device();val b=device();d.set(home+"n.vcf",card("n","Nora","TEL;TYPE=CELL:1","TITLE:Teacher"));Sync.run(a,d);Sync.run(b,d)
        a.edit("Nora"){it.copy(nickname="Nono")};b.edit("Nora"){it.copy(org="School")};for(l in listOf(a,b,a))Sync.run(l,d)
        for(l in listOf(a,b))assertEquals("Nono" to "School",l.see("Nora").card.let{it.nickname to it.org})
        a.edit("Nora"){it.copy(title="Coach")};b.edit("Nora"){it.copy(title="Head coach",note="Kept")};Sync.run(a,d);Sync.run(b,d)
        val s=b.see("Nora");assertTrue(s.clash);assertEquals("Head coach",s.card.title);assertFalse(d.raw("n").contains("Head"));assertEquals(listOf("Head coach" to "Coach"),b.choices(s.card.href)!!.open.map{it.mine to it.theirs})
        Sync.run(b,d);assertTrue(b.see("Nora").clash);assertThrows(IllegalArgumentException::class.java){b.choose(s.card.href,emptyMap())}
        b.choose(s.card.href,mapOf("TITLE" to Take.MINE));Sync.run(b,d);Sync.run(a,d);for(l in listOf(a,b))assertEquals("Head coach" to "Kept",l.see("Nora").card.let{it.title to it.note})
        a.edit("Nora"){it.copy(title="One")};b.edit("Nora"){it.copy(title="Two")};Sync.run(a,d);Sync.run(b,d);b.keepBoth(s.card.href);Sync.run(b,d)
        assertEquals(listOf("One","Two"),d.at.values.map{Cards.values(it.raw,"TITLE").single()}.sorted());assertEquals(2,d.at.values.map{Cards.values(it.raw,"UID")}.distinct().size)
    }
    @Test fun aChangeWinsOverADeletion(){
        val d=Fake();val l=device();for(n in listOf("a" to "Amara","b" to "Ben","c" to "Cleo"))d.set("$home${n.first}.vcf",card(n.first,n.second));Sync.run(l,d)
        d.at.remove(home+"a.vcf");d.at.remove(home+"c.vcf");l.edit("Amara"){it.copy(nickname="Ama")};l.remove(l.see("Ben").card);d.set(home+"b.vcf",card("b","Ben","NOTE:new"))
        Sync.run(l,d);assertEquals(listOf("Amara","Ben"),d.names());assertEquals(listOf("Amara","Ben"),l.names());assertEquals("new",l.see("Ben").card.note)
    }
    @Test fun anOpenEditorLosesNeitherChange(){
        val d=Fake();val l=device();d.set(home+"n.vcf",card("n","Nora","TITLE:x"));Sync.run(l,d);val open=l.see("Nora").card
        d.set(home+"n.vcf",card("n","Nora","TITLE:x","NOTE:there"));Sync.run(l,d);l.save(home,Cards.encode(open.copy(nickname="Nono"),open),open);assertEquals("there" to "Nono",l.see("Nora").card.let{it.note to it.nickname})
        Sync.run(l,d);val again=l.see("Nora").card;d.set(home+"n.vcf",Cards.encode(again.copy(title="There"),again));Sync.run(l,d);val mine=Cards.encode(again.copy(title="Here"),again)
        assertEquals(listOf("Job title"),l.save(home,mine,again).choice!!.open.map{it.label});assertEquals("There",l.see("Nora").card.title);l.save(home,mine,again,mapOf("TITLE" to Take.MINE));Sync.run(l,d);assertTrue(d.raw("n").contains("TITLE:Here"))
    }
    @Test fun aRefusalIsToldOnceAndStopsNobodyElse(){
        val d=Fake();val l=device();Sync.run(l,d);l.add("big","Big");l.add("ok","Ok");d.refuse={"FN:Big" in it&&"NICKNAME" !in it};Sync.run(l,d);assertEquals(listOf("Ok"),d.names());assertEquals("too large",l.see("Big").refused)
        val n=d.log.count{it=="write"};Sync.run(l,d);assertEquals(n,d.log.count{it=="write"});l.edit("Big"){it.copy(nickname="small")};Sync.run(l,d);assertEquals(listOf("Big","Ok"),d.names())
    }
    @Test fun anEmptyAnswerDeletesNobody(){
        val d=Fake();val l=device();repeat(6){d.set("$home$it.vcf",card("u$it","P$it"))};Sync.run(l,d);val all=d.at.toMap();d.at.clear();assertThrows(IllegalStateException::class.java){Sync.run(l,d)};assertEquals(6,l.shown().size)
        d.at.putAll(all);val books=d.list;d.list=emptyList();assertThrows(IllegalStateException::class.java){Sync.run(l,d)};d.list=books;d.at.remove(home+"1.vcf");Sync.run(l,d);assertEquals(5,l.shown().size)
    }
    @Test fun contactsFromBeforeTheAccountGoAlong(){
        val here=Ledger.HERE;val d=Fake();val l=device();l.note{it.copy(account=Account("1"),books=listOf(Book(here,"On this phone")))}
        l.save(here,card("x","Xena"),null);l.saveAll(listOf(Ledger.Change(here,card("i","Iris","NOTE:here"),null,"import-i.vcf")));l.save(here,card("y","Yuri","TITLE:Here"),null)
        d.set(home+"import-i.vcf",card("i","Iris","TEL:1"));d.set(home+"y.vcf",card("y","Yuri","TITLE:There"));d.cut={if(it=="cards")Cut.BEFORE else null};broken{Sync.run(l,d)};assertEquals(3,l.shown().size)
        d.cut={null};Sync.run(l,d);assertEquals(listOf("Iris","Xena","Yuri"),d.names());assertEquals("here" to listOf("1"),l.see("Iris").card.let{it.note to it.phone});assertEquals(listOf("Here" to "There"),l.choices(l.see("Yuri").card.href)!!.open.map{it.mine to it.theirs});assertTrue(l.entries().all{it.book==home})
    }
    @Test fun signingOutStopsTheWorkAndLeavesNothing(){
        val v=MemoryVault();val d=Fake();val l=device(v);l.note{it.copy(account=Account("1","https://dav.example","owen"))};repeat(9){d.set("$home$it.vcf",card("u$it","P$it"))};var n=0;d.cut={if(++n==5)l.wipe();null}
        assertThrows(LeftHere::class.java){Sync.run(l,d)};assertEquals(0,l.entries().size);assertEquals(0,device(v).entries().size);assertNull(l.meta.account)
    }
    @Test fun theSamePersonTwiceIsRefusedAndAFullPhoneChangesNothing(){
        var full=false;val inner=MemoryVault();val l=device(object:Vault by inner{override fun write(meta:Meta?,put:List<Entry>,gone:List<String>){check(!full){"full"};inner.write(meta,put,gone)}})
        l.add("x","Xena");assertThrows(IllegalArgumentException::class.java){l.add("x","Other")};full=true;assertThrows(IllegalStateException::class.java){l.edit("Xena"){it.copy(nickname="no")}};assertEquals("",l.see("Xena").card.nickname);full=false
        l.remove(l.see("Xena").card);assertEquals(0,l.entries().size)
    }
    @Test fun changesAtTheSameTimeAllArrive(){val l=device();List(20){i->Thread{l.add("u$i","P$i")}.apply{start()}}.forEach{it.join()};assertEquals(20,l.shown().size)}
    @Test fun anEntryIsTheSameAfterPacking(){
        for(e in listOf(Entry("/a/b.vcf","raw ä😀"),Entry("/a/b.vcf","r","\"1\"","b",Waits.DELETE,7,Clash("c","\"2\""),"no","t")))assertEquals(e,Entry.unpack(e.pack()))
        for(m in listOf(Meta(),Meta(Account("1","https://dav.example","owen"),listOf(Book("/a/","Ä",false)),5,false,true)))assertEquals(m,Meta.unpack(m.pack()))
        assertThrows(Exception::class.java){Entry.unpack(Entry("/a/b.vcf","raw").pack().copyOf(9))}
    }
    @Test fun aSealRefusesAnotherNameOrAChangedPiece(){
        val s=Seal(javax.crypto.spec.SecretKeySpec(ByteArray(32){it.toByte()},"AES"));val box=s.lock("one","Nora".toByteArray());assertEquals("Nora",String(s.unlock("one",box)));assertFalse(String(box,Charsets.ISO_8859_1).contains("Nora"))
        assertThrows(Exception::class.java){s.unlock("two",box)};assertThrows(Exception::class.java){s.unlock("one",box.copyOf().also{it[20]=(it[20]+1).toByte()})};assertFalse(box.contentEquals(s.lock("one","Nora".toByteArray())))
    }
    /** Three phones, random work and a bad connection: in the end all have the same, and nobody is lost or doubled. */
    @Test fun nothingIsLostOverABadConnection(){
        val r=Random(11)
        repeat(60){run->
            val d=Fake();val vaults=List(3){MemoryVault()};val all=vaults.map{device(it)}.toMutableList();val added=mutableSetOf<String>();val removed=mutableSetOf<String>();var n=0;all.forEach{Sync.run(it,d)}
            fun sites(c:Card,x:String)=c.copy(websites=c.websites+"https://$x.example")
            repeat(70){step->
                val i=r.nextInt(3);val l=all[i];val c=l.shown().filter{!it.clash}.randomOrNull(r)?.card
                when(r.nextInt(6)){
                    0->{l.add("p${++n}","Person $n");added.add("p$n")}
                    1,2->if(c!=null)l.save(home,Cards.encode(sites(c,"t$step"),c),c)
                    3->if(c!=null&&r.nextInt(3)==0){l.remove(c);removed.add(c.uid)}
                    4->if(c!=null)l.save(home,Cards.encode(c.copy(title="Title $step"),c),c)
                    else->{d.cut={when(r.nextInt(18)){0->Cut.BEFORE;1->Cut.AFTER;else->null}};try{Sync.run(l,d)}catch(_:NotAnswering){}catch(e:IllegalStateException){if("keep changing" !in e.message.orEmpty())throw e};d.cut={null};if(r.nextInt(4)==0)all[i]=device(vaults[i])}
                }
            }
            repeat(4){for(l in all){Sync.run(l,d);for(s in l.shown())if(s.clash)l.choose(s.card.href,l.choices(s.card.href)!!.open.associate{it.id to if(r.nextBoolean())Take.MINE else Take.THEIRS})}};all.forEach{Sync.run(it,d)}
            for(l in all){assertEquals(0,l.waiting().size);assertEquals("run $run",d.at.keys,l.entries().map{it.href}.toSet());for(e in l.entries())assertTrue(Merge.same(e.raw,d.at.getValue(e.href).raw))}
            val uids=d.at.values.map{Cards.values(it.raw,"UID").single()};assertEquals(uids.size,uids.distinct().size);for(u in added-removed)assertTrue("lost $u",u in uids)
        }
    }
    @Test fun theWordsNeverClaimTooMuch(){
        assertEquals(Phase.OFFLINE,SyncState.phaseOf(NotAnswering("x",true),true));assertEquals(Phase.SILENT,SyncState.phaseOf(NotAnswering("x"),true));assertEquals(Phase.OFFLINE,SyncState.phaseOf(NotAnswering("x"),false));assertEquals(Phase.SIGN_IN,SyncState.phaseOf(SignedOut(),true));assertEquals(Phase.TROUBLE,SyncState.phaseOf(IllegalStateException("x"),true))
        assertEquals("2 changes will be sent later.",SyncState.told(Phase.OFFLINE,2).text);assertEquals("1 change waits here. Contacts keeps trying.",SyncState.told(Phase.SILENT,1).text);assertTrue(SyncState.told(Phase.IDLE,0,1,5).title.startsWith("Everything else"));assertFalse(SyncState.told(Phase.IDLE,1,0,5).title.contains("same"))
        val s=Shown(Card(name="Ben"),true,false,null,false,1);assertNull(SyncState.told(s,Phase.RUNNING));assertEquals("Sent to DAV when you are back online.",SyncState.told(s,Phase.OFFLINE)!!.text)
        // The same words as the web app, except that it says "device".
        val web=java.io.File("../../web/src/state.js").readText();for(w in listOf("Everything here still works.","DAV isn't answering","Contacts keeps trying.","Sign in to sync again","Syncing stopped","Everything is the same in DAV","Sent to DAV when you are back online.","Sent to DAV as soon as it answers."))assertTrue(w,w in web)
    }
}
