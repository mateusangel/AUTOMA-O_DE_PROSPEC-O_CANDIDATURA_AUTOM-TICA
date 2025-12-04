document.addEventListener('DOMContentLoaded', function() {
    // Tab Switching
    const tabs = document.querySelectorAll('.tab-btn');
    const contents = document.querySelectorAll('.tab-content');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            contents.forEach(c => c.classList.remove('active'));
            
            tab.classList.add('active');
            document.getElementById(tab.dataset.tab).classList.add('active');
        });
    });

    // Global State
    let extractedEmails = [];
    let uploadedAttachmentPath = null;

    // Email Extraction
    const extractBtn = document.getElementById('extract-btn');
    const extractForm = document.getElementById('extract-form');
    
    extractBtn.addEventListener('click', async () => {
        const urlsText = document.getElementById('urls').value;
        const urls = urlsText.split('\n').map(u => u.trim()).filter(u => u);
        const headless = document.getElementById('headless').checked;
        const contactPages = document.getElementById('contact-pages').checked;

        if (urls.length === 0) {
            alert('Por favor, insira pelo menos uma URL.');
            return;
        }

        setLoading(true, 'Extraindo emails...');
        log('Iniciando extração...', 'info');

        try {
            const response = await fetch('/processar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    urls: urls,
                    headless: headless,
                    tentar_paginas_contato: contactPages
                })
            });

            const data = await response.json();

            if (response.ok) {
                extractedEmails = data.emails_unicos;
                log(`Extração concluída! ${data.total_emails} emails encontrados.`, 'success');
                updateEmailList(extractedEmails);
                
                // Switch to send tab automatically if successful
                if (extractedEmails.length > 0) {
                    setTimeout(() => {
                        document.querySelector('[data-tab="send"]').click();
                    }, 1500);
                }
            } else {
                log(`Erro: ${data.erro}`, 'error');
            }
        } catch (error) {
            log(`Erro de conexão: ${error.message}`, 'error');
        } finally {
            setLoading(false);
        }
    });

    // File Upload
    const fileInput = document.getElementById('attachment');
    const fileLabel = document.getElementById('file-label');

    fileInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('arquivo', file);

        fileLabel.textContent = 'Enviando...';

        try {
            const response = await fetch('/upload-anexo', {
                method: 'POST',
                body: formData
            });

            const data = await response.json();

            if (response.ok) {
                uploadedAttachmentPath = data.caminho;
                fileLabel.textContent = `Anexo: ${data.nome_original} (Pronto)`;
                fileLabel.style.color = 'var(--success-color)';
                fileLabel.style.borderColor = 'var(--success-color)';
            } else {
                fileLabel.textContent = 'Erro no upload';
                alert(`Erro: ${data.erro}`);
            }
        } catch (error) {
            fileLabel.textContent = 'Erro no upload';
            alert(`Erro: ${error.message}`);
        }
    });

    // Email Sending
    const sendBtn = document.getElementById('send-btn');

    sendBtn.addEventListener('click', async () => {
        const email = document.getElementById('gmail-email').value;
        const password = document.getElementById('gmail-password').value;
        const subject = document.getElementById('email-subject').value;
        const body = document.getElementById('email-body').value;

        if (!email || !password || !subject || !body) {
            alert('Por favor, preencha todos os campos obrigatórios.');
            return;
        }

        if (extractedEmails.length === 0) {
            alert('Nenhum destinatário encontrado. Extraia emails primeiro.');
            return;
        }

        if (!confirm(`Você está prestes a enviar emails para ${extractedEmails.length} destinatários. Continuar?`)) {
            return;
        }

        setLoading(true, 'Enviando emails...');
        log('Iniciando envio em lote...', 'info');

        // Prepare recipients list
        const recipients = extractedEmails.map(email => ({
            email: email
            // Future: Add personalized fields here if CSV support is added
        }));

        try {
            const response = await fetch('/enviar-emails', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email_remetente: email,
                    senha_app: password,
                    destinatarios: recipients,
                    assunto_padrao: subject,
                    corpo_padrao: body,
                    caminho_anexo: uploadedAttachmentPath
                })
            });

            const data = await response.json();

            if (response.ok) {
                log(`Envio finalizado! Sucesso: ${data.total_enviados}, Falhas: ${data.total_falhas}`, 'success');
                
                // Log individual results
                data.resultados.forEach(res => {
                    if (res.sucesso) {
                        log(`✅ Enviado para: ${res.destinatario}`, 'success');
                    } else {
                        log(`❌ Falha para ${res.destinatario}: ${res.erro}`, 'error');
                    }
                });
            } else {
                log(`Erro no envio: ${data.erro}`, 'error');
            }
        } catch (error) {
            log(`Erro de conexão: ${error.message}`, 'error');
        } finally {
            setLoading(false);
        }
    });

    // Helpers
    function setLoading(isLoading, text = '') {
        const btns = document.querySelectorAll('.btn');
        btns.forEach(btn => btn.disabled = isLoading);
        
        const progress = document.querySelector('.progress-container');
        const status = document.querySelector('.status-text');
        
        if (isLoading) {
            progress.style.display = 'block';
            status.textContent = text;
            document.querySelector('.progress-fill').style.width = '100%'; // Simple indeterminate
        } else {
            progress.style.display = 'none';
            document.querySelector('.progress-fill').style.width = '0%';
        }
    }

    function log(message, type = 'info') {
        const container = document.getElementById('log-container');
        const entry = document.createElement('div');
        entry.className = `log-entry log-${type}`;
        entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        container.prepend(entry);
    }

    function updateEmailList(emails) {
        const container = document.getElementById('email-list');
        container.innerHTML = emails.map(e => `<div class="email-tag">${e}</div>`).join('');
        document.getElementById('recipient-count').textContent = emails.length;
    }
});
