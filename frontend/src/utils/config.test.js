import {resolveVoiceAgentId,LEGACY_VOICE_AGENT_ID} from './config';
test('original public voice agent survives absent or blank configuration, with explicit override and disable',()=>{expect(resolveVoiceAgentId(undefined)).toBe(LEGACY_VOICE_AGENT_ID);expect(resolveVoiceAgentId('')).toBe(LEGACY_VOICE_AGENT_ID);expect(resolveVoiceAgentId('agent_custom')).toBe('agent_custom');expect(resolveVoiceAgentId('agent_custom','false')).toBe('');});


test('original WhatsApp chat number is restored when blank, while overrides and explicit disable still work',async()=>{const {resolveWhatsAppNumber}=await import('./config');expect(resolveWhatsAppNumber('')).toBe('919343144870');expect(resolveWhatsAppNumber('+91 93431 44870')).toBe('919343144870');expect(resolveWhatsAppNumber('12025550123')).toBe('12025550123');expect(resolveWhatsAppNumber('123')).toBe('');expect(resolveWhatsAppNumber('','false')).toBe('');});
