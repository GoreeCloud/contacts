package com.goreecloud.contacts.dav

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.ColorSpace
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.util.Base64
import java.io.InputStream

object ContactPhoto {
    private const val INPUT_LIMIT=12*1024*1024
    private const val SIDE=384
    private fun bounded(input:InputStream):ByteArray{
        val out=ByteArrayOutputStream();val buffer=ByteArray(8192)
        while(true){val n=input.read(buffer);if(n<0)break;if(n==0)continue
            require(out.size()+n<=INPUT_LIMIT){"Unsupported photo size (12 MiB maximum)."};out.write(buffer,0,n)}
        return out.toByteArray()
    }
    fun select(context:Context,uri:Uri):String{
        require(uri.scheme=="content"){"Unsupported photo source."}
        val input=requireNotNull(context.contentResolver.openInputStream(uri)).use(::bounded)
        val bounds=BitmapFactory.Options().apply{inJustDecodeBounds=true}
        BitmapFactory.decodeByteArray(input,0,input.size,bounds)
        require(bounds.outMimeType in setOf("image/jpeg","image/png","image/webp")&&bounds.outWidth in 1..8192&&bounds.outHeight in 1..8192&&bounds.outWidth.toLong()*bounds.outHeight<=32_000_000){"Unsupported photo dimensions or format."}
        val bitmap=if(Build.VERSION.SDK_INT>=28){
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(java.nio.ByteBuffer.wrap(input))){decoder,info,_->
                val scale=minOf(1.0,SIDE.toDouble()/maxOf(info.size.width,info.size.height))
                decoder.setTargetSize(maxOf(1,(info.size.width*scale).toInt()),maxOf(1,(info.size.height*scale).toInt()))
                decoder.allocator=ImageDecoder.ALLOCATOR_SOFTWARE
                decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
            }
        }else{
            var sample=1;while(maxOf(bounds.outWidth,bounds.outHeight)/sample>SIDE*2)sample*=2
            requireNotNull(BitmapFactory.decodeByteArray(input,0,input.size,BitmapFactory.Options().apply{inSampleSize=sample}))
        }
        try{
            val scale=minOf(1.0,SIDE.toDouble()/maxOf(bitmap.width,bitmap.height))
            val scaled=Bitmap.createScaledBitmap(bitmap,maxOf(1,(bitmap.width*scale).toInt()),maxOf(1,(bitmap.height*scale).toInt()),true)
            try{
                for(q in listOf(85,72,58,42,28)){
                    val out=ByteArrayOutputStream()
                    require(scaled.compress(Bitmap.CompressFormat.JPEG,q,out)){"Unsupported photo encoding."}
                    val b=out.toByteArray()
                    if(b.size<=PhotoProperty.MAX_BYTES)return Base64.getEncoder().encodeToString(b)
                }
                error("Unsupported photo: could not fit the size limit.")
            }finally{if(scaled!==bitmap)scaled.recycle()}
        }finally{bitmap.recycle();input.fill(0)}
    }
    fun decode(photo:PhotoProperty.Embedded):Bitmap?{
        val b=PhotoProperty.bytes(photo)?:return null
        return try{
            val options=BitmapFactory.Options().apply{inJustDecodeBounds=true}
            BitmapFactory.decodeByteArray(b,0,b.size,options)
            if(options.outWidth !in 1..2048||options.outHeight !in 1..2048||options.outWidth.toLong()*options.outHeight>4_000_000||options.outMimeType!=photo.mime)return null
            var sample=1;while(maxOf(options.outWidth,options.outHeight)/sample>SIDE*2)sample*=2
            BitmapFactory.decodeByteArray(b,0,b.size,BitmapFactory.Options().apply{inSampleSize=sample})
        }catch(_:Exception){null}
    }
}
