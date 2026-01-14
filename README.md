# Painel Guias Vite

Este projeto contém uma implementação do *Painel de Guias* em formato compatível com Vite e deploy no Vercel. O painel permite importar guias médicas, preencher valores a partir de catálogos GEAP/CNEN, gerenciar remessas de pagamento e, nesta versão, inclui um monitor de guias que agrupa os exames por guia e exibe cartões estilo **Papers, Please**.

## Funcionalidades principais

- **Bonecos**: 500 slots onde você cola o texto da guia copiada (Ctrl+C) e envia para a tabela. Há um botão extra "📋" que cola o conteúdo **sem formatação**, removendo quebras de linha.
- **Tabela editável**: linhas com valores podem ser filtradas, comparadas por lista ou exportadas (CSV/TSV/TXT).
- **Catálogos**: carregue catálogos GEAP e CNEN no formato `Código;Descrição;Valor` para preencher valores e sugerir nomenclaturas.
- **Remessas**: organize as guias aprovadas em remessas, some valores e marque como pagas.
- **Monitor de Guias**: agrupa as linhas da tabela por guia e exibe cards com foto de cartoon, nome, número da guia, data de emissão, lista de exames e total. Permite filtrar por nome/guia, selecionar cartões, somar os selecionados, marcar como pago e remover.

## Como rodar localmente

1. Instale as dependências:

```bash
npm install
```

2. Rode o servidor de desenvolvimento:

```bash
npm run dev
```

3. Acesse o painel em `http://localhost:5173`.

## Como publicar no Vercel

1. Faça o push deste repositório para o GitHub.
2. No painel da Vercel, importe o repositório e use o preset **Vite**.
3. Configure os comandos:
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`

O deploy será gerado automaticamente e você terá uma URL para acessar seu painel online.