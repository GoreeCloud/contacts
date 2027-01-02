package com.goreecloud.contacts.dav

import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale
import java.util.UUID

/** One detail that was changed in two places. [mine] and [theirs] are in the words that a person reads. */
data class Choice(val id:String,val label:String,val mine:String,val theirs:String)
/** [raw] is the contact with everything in it, or null while [open] still has to be answered. [also] names what fits by itself. */
data class Merged(val raw:String?,val open:List<Choice>,val also:List<String>)
enum class Take{MINE,THEIRS}

/**
 * Three versions of one contact: what both sides knew, what was changed here, and what was changed elsewhere.
 * Changes that fit are put together. Only when both changed the same detail differently does a person have to choose.
 * The same rules as merge.js of the web app; merge-cases.txt holds both to them.
 */
object Merge {
    private val FRAME=setOf("BEGIN","VERSION","UID","END")
    private val THEIRS=setOf("REV","PRODID")
    private val MANY=setOf("TEL","EMAIL","URL","ADR","IMPP","RELATED","CATEGORIES","MEMBER","X-ADDRESSBOOKSERVER-MEMBER","X-ABRELATEDNAMES","X-SOCIALPROFILE")
    private val DAYS=setOf("BDAY","ANNIVERSARY","X-GOREECLOUD-ANNIVERSARY")
    private val NAMES=mapOf("N" to "Name","FN" to "Name","NICKNAME" to "Nickname","TITLE" to "Job title","ORG" to "Organization","BDAY" to "Birthday","ANNIVERSARY" to "Anniversary",
        "X-GOREECLOUD-ANNIVERSARY" to "Anniversary","NOTE" to "Note","PHOTO" to "Photo","TEL" to "Phone","EMAIL" to "Email","URL" to "Website","ADR" to "Address")
    private val group=Regex("^([A-Za-z0-9-]+)\\.[A-Za-z0-9-]+[;:]")
    private val firstType=Regex(";(?:TYPE=)?\"?([A-Za-z]+)",RegexOption.IGNORE_CASE)
    private fun upper(s:String)=s.uppercase(Locale.ROOT)
    private fun groupOf(l:String)=group.find(l)?.groupValues?.get(1).orEmpty()

    /** The same line in another spelling counts as the same: capitals of names and types, the order of types, the number of a group. */
    private fun plain(line:String):String {
        // The first colon that is not inside quotation marks.
        val at=line.indices.firstOrNull{i->line[i]==':'&&line.drop(i+1).count{it=='"'}%2==0}?:line.indexOf(':').coerceAtLeast(0)
        val said=line.substring(0,at).split(';').drop(1).flatMap{p->
            val n=p.substringBefore('=');if('=' !in p)listOf("TYPE="+upper(n)) else p.substringAfter('=').replace("\"","").split(',').map{upper(n)+"="+upper(it)}
        }.sorted()
        return Cards.key(line)+";"+said.joinToString(";")+":"+line.substring(at+1)
    }
    private fun lines(raw:String)=Cards.lines(raw).filter{Cards.key(it) !in FRAME}
    private fun told(raw:String)=Cards.values(raw,"UID").firstOrNull() to lines(raw).filter{Cards.key(it) !in THEIRS}.map(::plain).sorted()
    fun same(a:String,b:String)=a==b||told(a)==told(b)

    /** What [a] has and [b] does not, one for one, so that two equal lines count twice. */
    private fun less(a:List<String>,b:List<String>):List<String>{val left=b.map(::plain).toMutableList();return a.filter{!left.remove(plain(it))}}

    private fun day(v:String):String {
        val s=if(v.matches(Regex("\\d{8}")))v.substring(0,4)+"-"+v.substring(4,6)+"-"+v.substring(6) else v
        return runCatching{LocalDate.parse(s).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG))}.getOrDefault(s)
    }
    private fun says(k:String,l:String?):String {
        val v=Cards.unescape((l?:return "Removed").substringAfter(':')).trim()
        return when(k){"PHOTO"->"A photo";in DAYS->day(v);"ADR","ORG"->v.split(';').filter{it.isNotEmpty()}.joinToString(", ");else->v.replaceFirst(Regex("^(tel|mailto):",RegexOption.IGNORE_CASE),"")}.ifEmpty{"Removed"}
    }
    private fun typeOf(l:String):String {
        val t=upper(firstType.find(l.substringBefore(':'))?.groupValues?.get(1)?:return "")
        return if(t=="PREF"||t=="VALUE")"" else LabeledValues.label(t)+" "
    }
    /** A line with an own label ("item1.TEL" and "item1.X-ABLabel") is found by its group. Two sides may both have made an "item1" for different things. */
    private fun apartGroups(mine:List<String>,base:List<String>,theirs:List<String>):List<String> {
        val known=base.map(::groupOf).toSet();val there=theirs.map(::groupOf).toSet();val taken=(base+theirs+mine).map(::groupOf).toMutableSet();val next=mutableMapOf<String,String>()
        return mine.map{l->
            val g=groupOf(l)
            if(g.isEmpty()||g in known||g !in there)l else next.getOrPut(g){var n=1;while("item$n" in taken)n++;taken.add("item$n");"item$n"}+l.substring(g.length)
        }
    }
    private val preferred=Regex(";?TYPE=PREF|;?PREF=[^;]*")
    /** The new value that stands where an old one stood: one of the same type if there is one, otherwise the first. */
    private fun instead(pool:MutableList<String>,old:String):String? {
        fun types(l:String)=plain(l).substringBefore(':').replace(preferred,"")
        if(pool.isEmpty())return null
        return pool.removeAt(pool.indexOfFirst{types(it)==types(old)}.coerceAtLeast(0))
    }

    fun merge(base:String,mine:String,theirs:String,take:Map<String,Take> = emptyMap()):Merged {
        val b0=lines(base);val t0=lines(theirs);val m0=apartGroups(lines(mine),b0,t0)
        val out=mutableListOf<String>();val open=LinkedHashMap<String,Choice>();val also=LinkedHashSet<String>()
        fun settle(k:String,id:String,label:String,a:String?,t:String?):String? {
            if(a==null&&t==null||a!=null&&t!=null&&plain(a)==plain(t))return a?:t
            when(take[id]){Take.MINE->return a;Take.THEIRS->return t;null->{}}
            // Name parts and the full name are one question, told by the full name.
            if(id !in open||k=="FN")open[id]=Choice(id,label,says(k,a),says(k,t))
            return null
        }
        for(k in (t0+m0+b0).map{Cards.key(it)}.distinct()) {
            val b=b0.filter{Cards.key(it)==k};val m=m0.filter{Cards.key(it)==k};val t=t0.filter{Cards.key(it)==k}
            val gone=less(b,m);val lost=less(b,t);val added=less(m,b).toMutableList();val came=less(t,b).toMutableList()
            val name=NAMES[k]?:"A detail of another app"
            if((came.isNotEmpty()||lost.isNotEmpty())&&k !in THEIRS&&(less(t,m).isNotEmpty()||less(m,t).isNotEmpty()))also.add(k)
            if(k in THEIRS||added.isEmpty()&&gone.isEmpty()){out.addAll(t);continue}
            if(came.isEmpty()&&lost.isEmpty()||less(m,t).isEmpty()&&less(t,m).isEmpty()){out.addAll(m);continue}
            if(k !in MANY&&!k.startsWith("X-")&&maxOf(b.size,m.size,t.size)<2){settle(k,if(k=="FN")"N" else k,name,m.firstOrNull(),t.firstOrNull())?.let{out.add(it)};continue}
            // Both may add, and what one side removed stays removed. Only an old value that both replaced has to be chosen, each one on its own.
            val chosen=less(gone,less(gone,lost)).mapIndexedNotNull{i,old->
                val a=instead(added,old);val c=instead(came,old)
                settle(k,"$k:$i",when(k){"TEL"->(typeOf(old)+"phone").replaceFirstChar{it.uppercase()};"EMAIL"->(typeOf(old)+"email").replaceFirstChar{it.uppercase()};else->name},a,c)
            }
            out.addAll(less(less(b,gone),lost)+came+less(added,came)+chosen)
        }
        val fits=also.filterNot{k->open.keys.any{it==(if(k=="FN")"N" else k)||it.startsWith("$k:")}}.map{NAMES[it]?:"Other details"}.distinct()
        if(open.isNotEmpty())return Merged(null,open.values.toList(),fits)
        // The order of the other side stays, and what is new comes after it.
        val left=out.toMutableSet();val ordered=(t0+m0).filter{left.remove(it)};val seen=ordered.toMutableList()
        val frame=Cards.lines(theirs.ifEmpty{mine})
        return Merged(Cards.join(frame.filter{Cards.key(it) in setOf("BEGIN","VERSION","UID")}+ordered+out.filter{!seen.remove(it)}+frame.last()),emptyList(),fits)
    }
    /** The same contact as a second person: everything stays, only the identifier is new. */
    fun asNew(raw:String):String {val uid=UUID.randomUUID().toString();return Cards.join(Cards.lines(raw).map{if(Cards.key(it)=="UID")"UID:$uid" else it})}
}
