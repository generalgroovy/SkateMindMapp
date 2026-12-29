package io.github.generalgroovy.skatetree;

import java.io.ByteArrayInputStream;
import java.nio.charset.CharacterCodingException;
import java.util.Arrays;

public final class BackupIOTest {
    public static void main(String[] args) throws Exception {
        char[] chars = new char[512 * 1024];
        Arrays.fill(chars, 'é');
        String exact = new String(chars);
        byte[] bytes = BackupIO.encode(exact);
        assert bytes.length == 1024 * 1024;
        assert BackupIO.read(new ByteArrayInputStream(bytes)).equals(exact);
        assert BackupIO.read(new ByteArrayInputStream(BackupIO.encode("\uFEFF{}"))).equals("{}");
        try {
            BackupIO.encode(exact + "x");
            throw new AssertionError("Oversized export accepted");
        } catch (BackupIO.TooLarge expected) {}
        try {
            BackupIO.read(new ByteArrayInputStream(new byte[bytes.length + 1]));
            throw new AssertionError("Oversized import accepted");
        } catch (BackupIO.TooLarge expected) {}
        try {
            BackupIO.read(new ByteArrayInputStream(new byte[] { (byte) 0xC3 }));
            throw new AssertionError("Malformed UTF-8 accepted");
        } catch (CharacterCodingException expected) {}
        System.out.println("Backup byte limits and UTF-8 checks passed.");
    }
}
