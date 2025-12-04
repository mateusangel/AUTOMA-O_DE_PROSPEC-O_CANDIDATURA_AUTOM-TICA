from flask import Flask, render_template, request, jsonify, send_file
from script import EmailExtractor
from email_sender import EmailSender
import json
from datetime import datetime
import os
from werkzeug.utils import secure_filename

app = Flask(__name__)

# Diretório para armazenar resultados temporários
RESULTS_DIR = 'resultados'
UPLOADS_DIR = 'uploads'

for directory in [RESULTS_DIR, UPLOADS_DIR]:
    if not os.path.exists(directory):
        os.makedirs(directory)

@app.route('/')
def index():
    """Página principal"""
    return render_template('index.html')

@app.route('/processar', methods=['POST'])
def processar():
    """
    Endpoint para processar URLs e extrair emails
    """
    try:
        data = request.get_json()
        
        if not data or 'urls' not in data:
            return jsonify({'erro': 'URLs não fornecidas'}), 400
        
        urls = data['urls']
        tentar_paginas_contato = data.get('tentar_paginas_contato', True)
        headless = data.get('headless', False)
        
        if not urls or len(urls) == 0:
            return jsonify({'erro': 'Lista de URLs vazia'}), 400
        
        # Cria extrator
        extrator = EmailExtractor(
            headless=headless,
            browser='edge'
        )
        
        # Processa URLs (não salva JSON automaticamente)
        resultados = extrator.extrair_emails_multiplos_sites(
            urls=urls,
            tentar_paginas_contato=tentar_paginas_contato,
            salvar_json=False
        )
        
        # Coleta todos os emails únicos
        emails_unicos = set()
        for resultado in resultados:
            if resultado['sucesso'] and resultado['emails']:
                emails_unicos.update(resultado['emails'])
        
        # Prepara resposta
        resposta = {
            'resultados': resultados,
            'emails_unicos': sorted(list(emails_unicos)),
            'timestamp': datetime.now().isoformat(),
            'total_sites': len(urls),
            'sites_sucesso': sum(1 for r in resultados if r['sucesso']),
            'total_emails': len(emails_unicos)
        }
        
        # Salva resultado em arquivo temporário
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f'emails_extraidos_{timestamp}.json'
        filepath = os.path.join(RESULTS_DIR, filename)
        
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(resposta, f, indent=2, ensure_ascii=False)
        
        resposta['arquivo_salvo'] = filename
        
        return jsonify(resposta)
    
    except Exception as e:
        print(f"Erro ao processar: {e}")
        return jsonify({'erro': str(e)}), 500

@app.route('/upload-anexo', methods=['POST'])
def upload_anexo():
    """Endpoint para upload de arquivos anexos"""
    try:
        if 'arquivo' not in request.files:
            return jsonify({'erro': 'Nenhum arquivo enviado'}), 400
            
        arquivo = request.files['arquivo']
        if arquivo.filename == '':
            return jsonify({'erro': 'Nome de arquivo vazio'}), 400
            
        filename = secure_filename(arquivo.filename)
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        filename = f"{timestamp}_{filename}"
        filepath = os.path.join(UPLOADS_DIR, filename)
        
        arquivo.save(filepath)
        
        return jsonify({
            'mensagem': 'Arquivo enviado com sucesso',
            'caminho': filepath,
            'nome_original': arquivo.filename
        })
        
    except Exception as e:
        return jsonify({'erro': str(e)}), 500

@app.route('/enviar-emails', methods=['POST'])
def enviar_emails():
    """Endpoint para envio de emails"""
    try:
        data = request.get_json()
        
        # Validação básica
        required_fields = ['email_remetente', 'senha_app', 'destinatarios', 'assunto_padrao', 'corpo_padrao']
        for field in required_fields:
            if field not in data:
                return jsonify({'erro': f'Campo obrigatório faltando: {field}'}), 400
                
        email_sender = EmailSender(data['email_remetente'], data['senha_app'])
        
        resultados = email_sender.enviar_lote(
            lista_destinatarios=data['destinatarios'],
            assunto_padrao=data['assunto_padrao'],
            corpo_padrao=data['corpo_padrao'],
            caminho_anexo=data.get('caminho_anexo')
        )
        
        return jsonify({
            'mensagem': 'Processo de envio finalizado',
            'resultados': resultados,
            'total_enviados': sum(1 for r in resultados if r['sucesso']),
            'total_falhas': sum(1 for r in resultados if not r['sucesso'])
        })
        
    except Exception as e:
        return jsonify({'erro': str(e)}), 500

@app.route('/download/<filename>')
def download(filename):
    """
    Endpoint para download de arquivo de resultados
    """
    try:
        filepath = os.path.join(RESULTS_DIR, filename)
        if os.path.exists(filepath):
            return send_file(filepath, as_attachment=True)
        else:
            return jsonify({'erro': 'Arquivo não encontrado'}), 404
    except Exception as e:
        return jsonify({'erro': str(e)}), 500

@app.route('/health')
def health():
    """Health check endpoint"""
    return jsonify({'status': 'ok', 'timestamp': datetime.now().isoformat()})

if __name__ == '__main__':
    print("🚀 Servidor Flask iniciado!")
    print("📍 Acesse: http://localhost:5000")
    print("⏹️  Pressione Ctrl+C para parar")
    app.run(debug=True, host='0.0.0.0', port=5000)
