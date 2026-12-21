import sys, asyncio, truststore
truststore.inject_into_ssl()  # use the Windows certificate store; TLS verification stays on
import edge_tts
text_file, out, voice, rate, pitch = sys.argv[1:6]
text = open(text_file, encoding="utf-8").read()
asyncio.run(edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(out))
