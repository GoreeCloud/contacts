package com.goreecloud.contacts.dav

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteFullException
import android.database.sqlite.SQLiteOpenHelper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/** Locks and unlocks one piece with AES-256-GCM. The name of a piece goes into its seal, so that pieces can't be swapped. */
internal class Seal(private val key:SecretKey) {
    fun lock(name:String,plain:ByteArray):ByteArray {
        // The protected storage insists on choosing the nonce itself.
        val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key);c.updateAAD(name.toByteArray(Charsets.UTF_8))
        val locked=c.doFinal(plain);require(c.iv.size==12);return c.iv+locked
    }
    fun unlock(name:String,box:ByteArray):ByteArray {
        require(box.size>12+16){"Damaged storage."}
        val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key,GCMParameterSpec(128,box,0,12));c.updateAAD(name.toByteArray(Charsets.UTF_8))
        return c.doFinal(box,12,box.size-12)
    }
}

/**
 * The contacts in this app's own storage, encrypted. Each box has a random name, so not even the addresses can be read.
 * The key for the boxes lies locked beside them. Only a key in the phone's protected storage opens it, and that one never leaves it.
 */
class DeviceVault private constructor(private val db:SQLiteDatabase,private var seal:Seal):Vault {
    private val names=HashMap<String,String>()
    override val kept=true

    override fun read():Pair<Meta,List<Entry>> {
        names.clear();var meta=Meta();val entries=mutableListOf<Entry>()
        val boxes=LinkedHashMap<String,java.io.ByteArrayOutputStream>()
        db.query("box",arrayOf("name","data"),null,null,null,null,"name, part").use{while(it.moveToNext())boxes.getOrPut(it.getString(0)){java.io.ByteArrayOutputStream()}.write(it.getBlob(1))}
        for((name,box) in boxes){
            if(name==KEY)continue
            val plain=seal.unlock(name,box.toByteArray())
            if(name==META)meta=Meta.unpack(plain) else Entry.unpack(plain).let{entries.add(it);names[it.href]=name}
        }
        return meta to entries
    }
    override fun write(meta:Meta?,put:List<Entry>,gone:List<String>) {
        val new=HashMap<String,String>();val boxes=put.map{e->(names[e.href]?:new.getOrPut(e.href){UUID.randomUUID().toString()}) to e.pack()}+listOfNotNull(meta?.let{META to it.pack()})
        val locked=boxes.map{(name,plain)->name to seal.lock(name,plain)}
        try{
            db.beginTransaction()
            try{
                for(href in gone)names[href]?.let{db.delete("box","name=?",arrayOf(it))}
                for((name,data) in locked)store(db,name,data)
                db.setTransactionSuccessful()
            }finally{db.endTransaction()}
        }catch(e:SQLiteFullException){throw IllegalStateException("This phone has no room for that. Nothing was saved. Free some space and try again.",e)}
        gone.forEach(names::remove);names.putAll(new)
    }
    /** Everything goes, the key as well, and then nobody can read what may still lie in old parts of the storage. */
    override fun wipe() {
        db.beginTransaction()
        try{db.delete("box",null,null);seal=newSeal(db);db.setTransactionSuccessful()}finally{db.endTransaction()}
        names.clear()
    }
    fun close(){db.close()}

    companion object {
        private const val KEY="key"
        private const val META="meta"
        private const val ALIAS="contacts-storage"
        /** One row may hold less than a contact with a large photo, so a box is kept in parts. */
        private const val PART=512*1024
        private fun place(context:Context)=File(context.noBackupFilesDir,"contacts.db")
        private fun store(db:SQLiteDatabase,name:String,data:ByteArray){
            db.delete("box","name=?",arrayOf(name))
            for((i,from) in (data.indices step PART).withIndex())db.insertOrThrow("box",null,ContentValues().apply{put("name",name);put("part",i);put("data",data.copyOfRange(from,minOf(data.size,from+PART)))})
        }
        fun open(context:Context):DeviceVault {
            val file=place(context)
            val db=object:SQLiteOpenHelper(context,file.path,null,1){
                override fun onConfigure(db:SQLiteDatabase){db.rawQuery("PRAGMA secure_delete=ON",null).use{it.moveToFirst()}}
                override fun onCreate(db:SQLiteDatabase){db.execSQL("CREATE TABLE box(name TEXT NOT NULL,part INTEGER NOT NULL,data BLOB NOT NULL,PRIMARY KEY(name,part)) WITHOUT ROWID")}
                override fun onUpgrade(db:SQLiteDatabase,old:Int,new:Int){}
            }.writableDatabase
            val locked=db.query("box",arrayOf("data"),"name=?",arrayOf(KEY),null,null,null).use{if(it.moveToFirst())it.getBlob(0) else null}
            return DeviceVault(db,if(locked==null)newSeal(db) else Seal(SecretKeySpec(Seal(requireNotNull(phoneKey()){"The key for the storage is missing."}).unlock(KEY,locked),"AES")))
        }
        private fun newSeal(db:SQLiteDatabase):Seal {
            val key=ByteArray(32).also(SecureRandom()::nextBytes);store(db,KEY,Seal(phoneKey()?:newPhoneKey()).lock(KEY,key));return Seal(SecretKeySpec(key,"AES"))
        }
        /** For storage that can't be opened any more, and for starting again. */
        fun destroy(context:Context){
            SQLiteDatabase.deleteDatabase(place(context));runCatching{KeyStore.getInstance("AndroidKeyStore").apply{load(null)}.deleteEntry(ALIAS)}
        }
        private fun phoneKey():SecretKey?=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}.getKey(ALIAS,null) as? SecretKey
        private fun newPhoneKey():SecretKey=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").apply{
            init(KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        }.generateKey()
    }
}
