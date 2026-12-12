package com.salonbook.pro

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import java.io.ByteArrayOutputStream
import java.io.InputStream

/** Re-encode only pixels, never the selected image's metadata or location. */
internal object ShopPhoto {
    fun prepare(input: InputStream): ByteArray {
        val data = ByteArrayOutputStream().let { output ->
            val buffer = ByteArray(16384)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                require(n > 0 && output.size() + n <= 12 * 1024 * 1024)
                output.write(buffer, 0, n)
            }
            output.toByteArray()
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(data, 0, data.size, bounds)
        require(bounds.outMimeType in listOf("image/jpeg", "image/png", "image/webp"))
        require(bounds.outWidth > 0 && bounds.outHeight > 0 && bounds.outWidth.toLong() * bounds.outHeight <= 48000000)
        val side = maxOf(bounds.outWidth, bounds.outHeight)
        val options = BitmapFactory.Options().apply {
            inSampleSize = 1
            while (side / inSampleSize > 768) inSampleSize *= 2
        }
        val bitmap = requireNotNull(BitmapFactory.decodeByteArray(data, 0, data.size, options))
        val orientation = runCatching {
            ExifInterface(data.inputStream()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)
        }.getOrDefault(1)
        val matrix = Matrix().apply {
            postRotate(when (orientation) { 3, 4 -> 180f; 5, 6 -> 90f; 7, 8 -> 270f; else -> 0f })
            if (orientation in listOf(2, 4, 5, 7)) postScale(-1f, 1f)
        }
        val upright = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        val ratio = minOf(1f, 480f / maxOf(upright.width, upright.height))
        val image = Bitmap.createScaledBitmap(upright, maxOf(1, (upright.width * ratio).toInt()),
            maxOf(1, (upright.height * ratio).toInt()), true)
        val output = ByteArrayOutputStream()
        require(image.compress(Bitmap.CompressFormat.JPEG, 85, output))
        return output.toByteArray()
    }
}
