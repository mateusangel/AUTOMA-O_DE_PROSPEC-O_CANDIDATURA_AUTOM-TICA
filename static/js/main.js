// Estado da aplicação
let currentResults = null;

// Elementos DOM
const urlsTextarea = document.getElementById('urls-textarea');
const fileUpload = document.getElementById('file-upload');
const fileName = document.getElementById('file-name');
const processBtn = document.getElementById('process-btn');
const progressSection = document.getElementById('progress-section');
const progressFill = document.getElementById('progress-fill');
const progressText = document.getElementById('progress-text');
const resultsSection = document.getElementById('results-section');
const downloadJsonBtn = document.getElementById('download-json-btn');
const downloadCsvBtn = document.getElementById('download-csv-btn');

// Event Listeners
fileUpload.addEventListener('change', handleFileUpload);
processBtn.addEventListener('click', processUrls);
downloadJsonBtn.addEventListener('click', downloadJson);
downloadCsvBtn.addEventListener('click', downloadCsv);

/**
 * Manipula upload de arquivo
 */
function handleFileUpload(event) {
    const file = event.target.files[0];
    if (file) {
        fileName.textContent = file.name;
        
        const reader = new FileReader();
        reader.onload = function(e) {
            const content = e.target.result;
            urlsTextarea.value = content;
        };
        reader.readAsText(file);
    }
}

/**
 * Valida e limpa URLs
 */
function getValidUrls() {
    const text = urlsTextarea.value.trim();
    if (!text) return [];
    
    const urls = text.split('\n')
        .map(url => url.trim())
        .filter(url => url.length > 0);
    
    // Validação básica de URL
    const validUrls = urls.filter(url => {
        try {
            new URL(url);
            return true;
        } catch {
            return false;
        }
    });
    
    return validUrls;
}

/**
 * Processa URLs
 */
async function processUrls() {
    const urls = getValidUrls();
    
    if (urls.length === 0) {
        alert('Por favor, adicione pelo menos uma URL válida!');
        return;
    }
    
    // Desabilita botão e mostra progresso
    processBtn.disabled = true;
    processBtn.querySelector('.btn-text').textContent = 'Processando...';
    resultsSection.style.display = 'none';
    progressSection.style.display = 'block';
    progressFill.style.width = '0%';
    progressText.textContent = 'Iniciando extração...';
    
    // Opções
    const tentarPaginasContato = document.getElementById('tentar-paginas-contato').checked;
    const modoHeadless = document.getElementById('modo-headless').checked;
    
    try {
        const response = await fetch('/processar', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                urls: urls,
                tentar_paginas_contato: tentarPaginasContato,
                headless: modoHeadless
            })
        });
        
        if (!response.ok) {
            throw new Error('Erro ao processar URLs');
        }
        
        const data = await response.json();
        currentResults = data;
        
        // Simula progresso (já que o processamento é síncrono no backend)
        progressFill.style.width = '100%';
        progressText.textContent = 'Processamento concluído!';
        
        setTimeout(() => {
            progressSection.style.display = 'none';
            displayResults(data);
        }, 500);
        
    } catch (error) {
        console.error('Erro:', error);
        alert('Erro ao processar URLs. Verifique o console para mais detalhes.');
        progressSection.style.display = 'none';
    } finally {
        processBtn.disabled = false;
        processBtn.querySelector('.btn-text').textContent = 'Processar Sites';
    }
}

/**
 * Exibe resultados na interface
 */
function displayResults(data) {
    resultsSection.style.display = 'block';
    
    // Summary
    const totalSites = data.resultados.length;
    const sitesComSucesso = data.resultados.filter(r => r.sucesso).length;
    const totalEmails = data.emails_unicos.length;
    
    const summaryHTML = `
        <div class="summary-card">
            <h4>Sites Processados</h4>
            <div class="value">${totalSites}</div>
        </div>
        <div class="summary-card">
            <h4>Sites com Sucesso</h4>
            <div class="value">${sitesComSucesso}</div>
        </div>
        <div class="summary-card">
            <h4>Emails Encontrados</h4>
            <div class="value">${totalEmails}</div>
        </div>
    `;
    document.getElementById('results-summary').innerHTML = summaryHTML;
    
    // Emails consolidados
    const emailsListHTML = data.emails_unicos.length > 0
        ? data.emails_unicos.map(email => `
            <div class="email-item">${email}</div>
        `).join('')
        : '<p class="no-emails">Nenhum email foi encontrado</p>';
    
    document.getElementById('emails-list').innerHTML = emailsListHTML;
    
    // Detalhes por site
    const sitesDetailsHTML = data.resultados.map(resultado => `
        <div class="site-card">
            <div class="site-header">
                <div class="site-url">${resultado.url}</div>
                <span class="site-status ${resultado.sucesso ? 'status-success' : 'status-error'}">
                    ${resultado.sucesso ? '✓ Sucesso' : '✗ Erro'}
                </span>
            </div>
            ${resultado.erro ? `<p style="color: var(--danger); margin-bottom: 0.5rem;">Erro: ${resultado.erro}</p>` : ''}
            <div class="site-emails">
                ${resultado.emails && resultado.emails.length > 0
                    ? resultado.emails.map(email => `<span class="site-email">${email}</span>`).join('')
                    : '<span class="no-emails">Nenhum email encontrado</span>'
                }
            </div>
        </div>
    `).join('');
    
    document.getElementById('sites-details').innerHTML = sitesDetailsHTML;
    
    // Scroll suave para resultados
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Download JSON
 */
function downloadJson() {
    if (!currentResults) return;
    
    const dataStr = JSON.stringify(currentResults, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `emails_extraidos_${new Date().getTime()}.json`;
    link.click();
    URL.revokeObjectURL(url);
}

/**
 * Download CSV
 */
function downloadCsv() {
    if (!currentResults) return;
    
    // Cria CSV com todos os emails
    let csv = 'Email\n';
    currentResults.emails_unicos.forEach(email => {
        csv += `${email}\n`;
    });
    
    const dataBlob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `emails_${new Date().getTime()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}
