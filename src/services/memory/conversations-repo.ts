import crypto from 'node:crypto';
import type { ChatMessage, ConversationThread, PersonaId } from '../../shared/types/index.js';
import type { SqliteStore } from '../storage/sqlite-store.js';

export class ConversationsRepository {
  constructor(private readonly sqlite: SqliteStore) {}

  listConversations(): ConversationThread[] {
    const db = this.sqlite.getDatabase();
    const stmt = db.prepare(`
      SELECT c.id, c.title, c.persona_id, c.project_id, c.previous_interaction_id, c.created_at, c.updated_at,
             COUNT(m.id) AS message_count
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id
      GROUP BY c.id
      ORDER BY c.updated_at DESC
    `);
    const rows: ConversationThread[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      rows.push({
        id: String(row.id),
        title: String(row.title),
        personaId: String(row.persona_id) as PersonaId,
        projectId: row.project_id ? String(row.project_id) : null,
        previousInteractionId: row.previous_interaction_id ? String(row.previous_interaction_id) : null,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        messageCount: Number(row.message_count ?? 0),
      });
    }
    stmt.free();
    return rows;
  }

  getConversation(id: string): ConversationThread | null {
    const db = this.sqlite.getDatabase();
    const stmt = db.prepare(`
      SELECT c.id, c.title, c.persona_id, c.project_id, c.previous_interaction_id, c.created_at, c.updated_at,
             COUNT(m.id) AS message_count
      FROM conversations c
      LEFT JOIN messages m ON m.conversation_id = c.id
      WHERE c.id = ?
      GROUP BY c.id
    `);
    stmt.bind([id]);
    const found = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    if (!found) return null;
    return {
      id: String(found.id),
      title: String(found.title),
      personaId: String(found.persona_id) as PersonaId,
      projectId: found.project_id ? String(found.project_id) : null,
      previousInteractionId: found.previous_interaction_id ? String(found.previous_interaction_id) : null,
      createdAt: String(found.created_at),
      updatedAt: String(found.updated_at),
      messageCount: Number(found.message_count ?? 0),
    };
  }

  async createConversation(input: {
    title?: string;
    personaId?: PersonaId;
    projectId?: string | null;
  }): Promise<ConversationThread> {
    const db = this.sqlite.getDatabase();
    const now = new Date().toISOString();
    const id = `conv_${crypto.randomUUID()}`;
    const title = (input.title?.trim() || 'New Companion Chat').slice(0, 120);
    const personaId = input.personaId ?? 'girlfriend';
    const projectId = input.projectId ?? null;

    db.run(
      `INSERT INTO conversations (id, title, persona_id, project_id, previous_interaction_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      [id, title, personaId, projectId, now, now],
    );
    await this.sqlite.persist();
    return {
      id,
      title,
      personaId,
      projectId,
      previousInteractionId: null,
      createdAt: now,
      updatedAt: now,
      messageCount: 0,
    };
  }

  async updateConversationMeta(
    id: string,
    patch: { title?: string; previousInteractionId?: string | null; projectId?: string | null },
  ): Promise<void> {
    const db = this.sqlite.getDatabase();
    const existing = this.getConversation(id);
    if (!existing) return;
    const now = new Date().toISOString();
    db.run(
      `UPDATE conversations SET title = ?, previous_interaction_id = ?, project_id = ?, updated_at = ? WHERE id = ?`,
      [
        patch.title ?? existing.title,
        patch.previousInteractionId !== undefined ? patch.previousInteractionId : existing.previousInteractionId,
        patch.projectId !== undefined ? patch.projectId : existing.projectId,
        now,
        id,
      ],
    );
    await this.sqlite.persist();
  }

  async deleteConversation(id: string): Promise<boolean> {
    const db = this.sqlite.getDatabase();
    db.run(`DELETE FROM messages WHERE conversation_id = ?`, [id]);
    db.run(`DELETE FROM conversations WHERE id = ?`, [id]);
    await this.sqlite.persist();
    return true;
  }

  getMessages(conversationId: string): ChatMessage[] {
    const db = this.sqlite.getDatabase();
    const stmt = db.prepare(`
      SELECT id, conversation_id, role, content, language, tool_calls_json, model_id, created_at, edited_at
      FROM messages
      WHERE conversation_id = ?
      ORDER BY created_at ASC
    `);
    stmt.bind([conversationId]);
    const list: ChatMessage[] = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      let toolCalls: ChatMessage['toolCalls'];
      if (row.tool_calls_json) {
        try {
          toolCalls = JSON.parse(String(row.tool_calls_json));
        } catch {
          toolCalls = undefined;
        }
      }
      list.push({
        id: String(row.id),
        conversationId: String(row.conversation_id),
        role: String(row.role) as ChatMessage['role'],
        content: String(row.content),
        language: row.language ? (String(row.language) as ChatMessage['language']) : undefined,
        toolCalls,
        modelId: row.model_id ? String(row.model_id) : undefined,
        createdAt: String(row.created_at),
        editedAt: row.edited_at ? String(row.edited_at) : undefined,
      });
    }
    stmt.free();
    return list;
  }

  async addMessage(input: {
    conversationId: string;
    role: ChatMessage['role'];
    content: string;
    language?: ChatMessage['language'];
    toolCalls?: ChatMessage['toolCalls'];
    modelId?: string;
  }): Promise<ChatMessage> {
    const db = this.sqlite.getDatabase();
    const now = new Date().toISOString();
    const id = `msg_${crypto.randomUUID()}`;
    db.run(
      `INSERT INTO messages (id, conversation_id, role, content, language, tool_calls_json, model_id, created_at, edited_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      [
        id,
        input.conversationId,
        input.role,
        input.content,
        input.language ?? null,
        input.toolCalls ? JSON.stringify(input.toolCalls) : null,
        input.modelId ?? null,
        now,
      ],
    );
    db.run(`UPDATE conversations SET updated_at = ? WHERE id = ?`, [now, input.conversationId]);
    await this.sqlite.persist();
    return {
      id,
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      language: input.language,
      toolCalls: input.toolCalls,
      modelId: input.modelId,
      createdAt: now,
    };
  }

  async editMessage(messageId: string, newContent: string): Promise<ChatMessage | null> {
    const db = this.sqlite.getDatabase();
    const now = new Date().toISOString();
    db.run(`UPDATE messages SET content = ?, edited_at = ? WHERE id = ?`, [newContent, now, messageId]);
    const stmt = db.prepare(`SELECT * FROM messages WHERE id = ?`);
    stmt.bind([messageId]);
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    await this.sqlite.persist();
    if (!row) return null;
    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      role: String(row.role) as ChatMessage['role'],
      content: String(row.content),
      modelId: row.model_id ? String(row.model_id) : undefined,
      createdAt: String(row.created_at),
      editedAt: row.edited_at ? String(row.edited_at) : undefined,
    };
  }

  async deleteMessage(messageId: string): Promise<boolean> {
    const db = this.sqlite.getDatabase();
    db.run(`DELETE FROM messages WHERE id = ?`, [messageId]);
    await this.sqlite.persist();
    return true;
  }

  searchMessages(query: string): Array<{ conversationId: string; conversationTitle: string; message: ChatMessage }> {
    const q = query.trim();
    if (!q) return [];
    const db = this.sqlite.getDatabase();
    const stmt = db.prepare(`
      SELECT m.*, c.title AS conv_title
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE m.content LIKE ?
      ORDER BY m.created_at DESC
      LIMIT 40
    `);
    stmt.bind([`%${q}%`]);
    const results: Array<{ conversationId: string; conversationTitle: string; message: ChatMessage }> = [];
    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push({
        conversationId: String(row.conversation_id),
        conversationTitle: String(row.conv_title),
        message: {
          id: String(row.id),
          conversationId: String(row.conversation_id),
          role: String(row.role) as ChatMessage['role'],
          content: String(row.content),
          modelId: row.model_id ? String(row.model_id) : undefined,
          createdAt: String(row.created_at),
        },
      });
    }
    stmt.free();
    return results;
  }

  exportConversationMarkdown(conversationId: string): string {
    const conv = this.getConversation(conversationId);
    const msgs = this.getMessages(conversationId);
    const header = `# ${conv?.title ?? 'AURA Conversation'}\nExported: ${new Date().toISOString()}\n\n---\n\n`;
    const body = msgs
      .map((m) => `### ${m.role === 'assistant' ? 'AURA' : 'You'} (${m.createdAt})\n\n${m.content}\n`)
      .join('\n');
    return header + body;
  }
}
