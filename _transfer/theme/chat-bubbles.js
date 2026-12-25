/* SMB Foods: a chat bubble for every WhatsApp chat with unread messages (25 Dec 2026; same file as the kit's 12_whatsapp/assets/chat_bubbles.js).
   Odoo shows a customer's chat only at the moment the message arrives, and only when the screen is open at that
   moment. Open Odoo later (the phone app after its notification, a new browser tab) and nothing on the screen says a
   customer is waiting, apart from the number on the Messages icon. With this file:
     - a WhatsApp chat with unread messages always has a bubble (bottom right, with its unread count), on a phone too;
     - the bubble this file made goes away by itself once the chat was read and folded again;
     - a bubble the user closes without reading stays away until a NEW message arrives in that chat;
     - nothing happens inside the Discuss app (it shows the chats itself), and no other chat is touched.
   The list of chats is asked from the server when Odoo opens and each time the screen comes back to the front
   (at most once a minute); in between, Odoo's own live updates keep the unread counts current.
   Odoo internals used (mail store, Odoo 20): store["discuss.channel"].records, channel.self_member_id
   .message_unread_counter, channel.chatWindow, store.ChatWindow.insert({channel}).fold(), chatWindow.close(),
   store.fetchChannel(id), and the fields is_self / is_pinned / message_unread_counter of discuss.channel.member.
   Every use is guarded: if Odoo changes one, this file does nothing. */
import { registry } from "@web/core/registry";

const TYPES = ["whatsapp"];
const EVERY_MS = 2000;
const REFRESH_MS = 60000;

registry.category("services").add("kit_chat_bubbles", {
    dependencies: ["mail.store", "orm"],
    start(env, { "mail.store": store, orm }) {
        const mine = new Set(); // chats whose bubble this file made
        const dismissed = new Map(); // chat id -> unread count when the user closed our bubble unread
        let lastRefresh = 0;

        const refresh = async () => {
            try {
                if (document.visibilityState !== "visible" || Date.now() - lastRefresh < REFRESH_MS) {
                    return;
                }
                lastRefresh = Date.now();
                // the user's pinned WhatsApp chats (closed conversations are unpinned by Odoo, so this list is short)
                const rows = await orm.silent.searchRead(
                    "discuss.channel.member",
                    [["is_self", "=", true], ["channel_id.channel_type", "in", TYPES], ["is_pinned", "=", true]],
                    ["channel_id", "message_unread_counter"],
                    { limit: 300 }
                );
                const Channel = store["discuss.channel"];
                for (const row of rows) {
                    const id = row.channel_id && row.channel_id[0];
                    if (id && row.message_unread_counter > 0 && Channel && !Channel.get(id)) {
                        // into Odoo's own list of chats; the loop below then gives it its bubble
                        await store.fetchChannel(id);
                    }
                }
            } catch {
                // nothing: the bubbles then follow Odoo's live updates only
            }
        };

        const tick = () => {
            try {
                const hub = store.chatHub;
                const Channel = store["discuss.channel"];
                if (!hub || !Channel || !Channel.records || !store.ChatWindow) {
                    return;
                }
                if (store.discuss && store.discuss.isActive) {
                    return;
                }
                const folded = new Set((hub.folded || []).map((cw) => cw.channel && cw.channel.id));
                for (const channel of Channel.records.values()) {
                    if (!TYPES.includes(channel.channel_type)) {
                        continue;
                    }
                    const id = channel.id;
                    const member = channel.self_member_id;
                    if (!member) {
                        continue;
                    }
                    const unread = member.message_unread_counter || 0;
                    const cw = channel.chatWindow;
                    if (unread > 0) {
                        if (cw) {
                            dismissed.delete(id);
                        } else if (mine.has(id)) {
                            // our bubble is gone and the chat is still unread: the user closed it
                            mine.delete(id);
                            dismissed.set(id, unread);
                        } else if (!dismissed.has(id) || unread > dismissed.get(id)) {
                            store.ChatWindow.insert({ channel }).fold();
                            mine.add(id);
                            dismissed.delete(id);
                        }
                    } else {
                        dismissed.delete(id);
                        if (mine.has(id)) {
                            if (!cw) {
                                mine.delete(id);
                            } else if (folded.has(id)) {
                                cw.close();
                                mine.delete(id);
                            }
                        }
                    }
                }
            } catch {
                // Odoo changed its chat internals: its own behaviour stays
            }
        };

        setTimeout(refresh, 3000);
        document.addEventListener("visibilitychange", refresh);
        setInterval(tick, EVERY_MS);
    },
});
