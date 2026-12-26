import { createChatId } from './chatId';
afterEach(() => vi.unstubAllGlobals());
test('LAN HTTP uses getRandomValues when randomUUID is unavailable', () => {
 const fill=vi.fn(bytes=>{for(let i=0;i<bytes.length;i++)bytes[i]=i;return bytes;});
 vi.stubGlobal('crypto',{getRandomValues:fill});
 expect(createChatId()).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
 expect(fill).toHaveBeenCalledOnce();
});
test('old embedded browsers can still create non-authentication chat identifiers', () => {
 vi.stubGlobal('crypto',undefined);
 const ids=Array.from({length:100},()=>createChatId());
 expect(new Set(ids).size).toBe(100);
 ids.forEach(id=>expect(id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/));
});
test('secure contexts retain their native UUID generator', () => {
 const uuid=vi.fn(()=> 'native-id');vi.stubGlobal('crypto',{randomUUID:uuid});
 expect(createChatId()).toBe('native-id');expect(uuid).toHaveBeenCalledOnce();
});
