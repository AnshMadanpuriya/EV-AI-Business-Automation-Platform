# RAG beside mic and softer slide text — 29 November 2026

The RAG launcher is now immediately left of the ElevenLabs microphone on the same baseline. WhatsApp remains directly above the microphone, with the original chat link, green mark and matching 48px button size. The RAG wrapper is positioned outside the WhatsApp/mic flex column, so changing screen height does not put WhatsApp beside the mic. Panels reserve clearance for the full two-button footprint; mobile panels sit above the shorter two-row dock.

The three-second carousel interval and absence of play/resume controls are retained. The eyebrow, heading and description now have their own eased fade and subtle upward movement, with 80/160/240ms delays. Their shared layer fades over 1.15 seconds. The grid preserves text height and primary-button positions. Reduced-motion preferences suppress spatial movement while keeping gentle opacity fading.

Twenty-five static layout/animation checks passed in a JavaScript runtime, including checks that reject the previous RAG placement. The execution environment was unavailable for a new full frontend build or browser render, so no new full-suite or physical-phone pass is claimed. The updater runs the actual frontend/workflow/source checks and build on the user's installed project before starting it.

Same-Wi-Fi mobile testing uses the laptop LAN address printed by npm start. The last supplied address was http://192.168.1.8:5000/; if the router changes it, use the newly printed Mobile testing URL. Microphone calls on a phone require HTTPS; website/chat testing can use LAN HTTP.

Env files, RAG implementation, account credentials, database records and the existing Windows UTF-8 fix are not replaced by this UI patch.
