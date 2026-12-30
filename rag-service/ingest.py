import os
import shutil
import tempfile
from knowledge import verified_sources
from pathlib import Path

from dotenv import load_dotenv
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_mistralai import MistralAIEmbeddings
from langchain_chroma import Chroma

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
CHROMA_DIR = BASE_DIR / "chroma_db"

load_dotenv(BASE_DIR.parent / ".env")
load_dotenv(BASE_DIR / ".env", override=True)


def load_all_documents():
    documents = []

    if not DATA_DIR.exists():
        raise FileNotFoundError(f"Data folder nahi mila: {DATA_DIR}")

    approved = verified_sources()
    supported_files = [DATA_DIR / name for name in approved]
    if not supported_files:
        raise FileNotFoundError(
            f"Data folder mein koi .txt, .md ya .pdf file nahi mili: {DATA_DIR}"
        )

    for file_path in supported_files:
        try:
            if file_path.stat().st_size == 0:
                print(f"Empty file skip: {file_path.name}")
                continue

            if file_path.suffix.lower() in [".txt", ".md"]:
                loader = TextLoader(
                    str(file_path),
                    encoding="utf-8"
                )
            elif file_path.suffix.lower() == ".pdf":
                loader = PyPDFLoader(str(file_path))
            else:
                continue

            file_documents = loader.load()

            brand_name = file_path.stem.lower()

            for document in file_documents:
                document.metadata["source"] = file_path.name
                document.metadata["brand"] = brand_name
                document.metadata["source_url"] = approved[file_path.name]["source_url"]
                document.metadata["reviewed_on"] = approved[file_path.name]["reviewed_on"]
                document.metadata["sha256"] = approved[file_path.name]["sha256"]

            documents.extend(file_documents)

            print(
                f"Loaded: {file_path.name} "
                f"({len(file_documents)} document)"
            )

        except Exception as error:
            print(f"File load error {file_path.name}: {error}")

    return documents


def create_vector_database():
    api_key = os.getenv("MISTRAL_API_KEY")

    if not api_key:
        raise ValueError(
            "MISTRAL_API_KEY .env file mein nahi mili."
        )

    print("\nEV files load ho rahi hain...")

    documents = load_all_documents()

    if not documents:
        raise ValueError(
            "Koi valid document load nahi hua. Data files check karo."
        )

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=900,
        chunk_overlap=120,
        separators=["\n\n", "\n", ". ", " ", ""]
    )

    chunks = splitter.split_documents(documents)

    print(f"\nTotal documents loaded: {len(documents)}")
    print(f"Total chunks created: {len(chunks)}")

    # Build in a temporary directory; keep the old index on embedding failure.
    embeddings = MistralAIEmbeddings(model="mistral-embed", api_key=api_key)
    temp = Path(tempfile.mkdtemp(prefix="chroma-stage-", dir=BASE_DIR))
    backup = BASE_DIR / "chroma_db.previous"
    try:
        vector_store = Chroma.from_documents(documents=chunks, embedding=embeddings,
            persist_directory=str(temp), collection_name="ev_vehicles")
        # Stop the RAG service before ingesting; restart after the index swap.
        if backup.exists():
            shutil.rmtree(backup)
        if CHROMA_DIR.exists():
            CHROMA_DIR.rename(backup)
        try:
            temp.rename(CHROMA_DIR)
        except OSError:
            if backup.exists():
                backup.rename(CHROMA_DIR)
            raise
        if backup.exists():
            shutil.rmtree(backup)
    finally:
        if temp.exists():
            shutil.rmtree(temp)

    print("\nChroma vector database successfully create ho gaya.")
    print(f"Database location: {CHROMA_DIR}")

    brand_files = sorted(
        set(chunk.metadata.get("brand", "unknown") for chunk in chunks)
    )

    print(f"Brands added: {', '.join(brand_files)}")

    return CHROMA_DIR


if __name__ == "__main__":
    create_vector_database()
