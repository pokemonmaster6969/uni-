
import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import { Client } from 'basic-ftp';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3001;
const FTP_HOST = process.env.FTP_HOST || 'test.rebex.net'; // Default public test FTP or localhost
const FTP_SECURE = process.env.FTP_SECURE === 'true';

app.use(cors());
app.use(bodyParser.json());

// In-memory session store: { sessionId: { user, password, lastActive } }
const sessions = {};

// Helper to get FTP client for a session
const getFtpClient = async (sessionId) => {
    const session = sessions[sessionId];
    if (!session) return null;

    const client = new Client();
    // client.ftp.verbose = true;

    try {
        await client.access({
            host: FTP_HOST,
            user: session.user,
            password: session.password,
            secure: FTP_SECURE,
            secureOptions: { rejectUnauthorized: false } // Often needed for self-signed certs or test servers
        });
        return client;
    } catch (err) {
        console.error("FTP Connection Error:", err);
        return null;
    }
};

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required' });
    }

    const client = new Client();
    // client.ftp.verbose = true;

    try {
        await client.access({
            host: FTP_HOST,
            user: username,
            password: password,
            secure: FTP_SECURE,
            secureOptions: { rejectUnauthorized: false }
        });

        // If successful, create session
        const sessionId = uuidv4();
        sessions[sessionId] = {
            user: username,
            password: password, // Note: In prod, encrypt this or use more secure method
            lastActive: Date.now()
        };

        client.close();
        res.json({ success: true, sessionId });
    } catch (err) {
        console.error("Login Failed:", err);
        res.status(401).json({ error: 'Authentication failed', details: err.message });
    }
});

app.post('/api/logout', (req, res) => {
    const { sessionId } = req.body;
    if (sessionId && sessions[sessionId]) {
        delete sessions[sessionId];
    }
    res.json({ success: true });
});

app.get('/api/files', async (req, res) => {
    const sessionId = req.headers.authorization;
    const path = req.query.path || '/';

    if (!sessionId || !sessions[sessionId]) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    const client = await getFtpClient(sessionId);
    if (!client) {
        return res.status(500).json({ error: 'Failed to connect to FTP' });
    }

    try {
        const list = await client.list(path);

        // Map to a cleaner format
        const files = list.map(f => ({
            name: f.name,
            type: f.isDirectory ? 1 : 0, // 1 for directory, 0 for file (matching standard-ish conventions or just strict typing)
            size: f.size,
            date: f.rawModifiedAt || f.modifiedAt,
            isDirectory: f.isDirectory
        }));

        res.json({ path, files });
    } catch (err) {
        console.error("List Error:", err);
        res.status(500).json({ error: 'Failed to list files', details: err.message });
    } finally {
        client.close();
    }
});

app.get('/api/download', async (req, res) => {
    const sessionId = req.query.sessionId || req.headers.authorization;
    const filePath = req.query.path;

    if (!sessionId || !sessions[sessionId]) {
        return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!filePath) {
        return res.status(400).json({ error: 'Path required' });
    }

    const client = await getFtpClient(sessionId);
    if (!client) {
        return res.status(500).json({ error: 'Failed to connect to FTP' });
    }

    try {
        // Set headers for download
        const filename = filePath.split('/').pop();
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'application/octet-stream');

        await client.downloadTo(res, filePath);
    } catch (err) {
        console.error("Download Error:", err);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Download failed', details: err.message });
        }
    } finally {
        client.close();
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`FTP Host Configured: ${FTP_HOST}`);
});
