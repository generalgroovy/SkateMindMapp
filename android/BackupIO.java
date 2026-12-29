package io.github.generalgroovy.skatetree;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

// The web app validates save contents. This boundary limits bytes and rejects
// malformed UTF-8 before a document can reach JavaScript.
final class BackupIO {
    private static final int LIMIT = 1024 * 1024;
    static final class TooLarge extends IOException {}

    static byte[] encode(String json) throws TooLarge {
        if (json.length() > LIMIT) throw new TooLarge();
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > LIMIT) throw new TooLarge();
        return bytes;
    }

    static String read(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = input.read(buffer)) != -1) {
            if (bytes.size() + n > LIMIT) throw new TooLarge();
            bytes.write(buffer, 0, n);
        }
        String text = StandardCharsets.UTF_8.newDecoder()
            .decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
        return text.startsWith("\uFEFF") ? text.substring(1) : text;
    }
}
