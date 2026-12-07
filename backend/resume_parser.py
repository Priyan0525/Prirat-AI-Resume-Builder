import pymupdf
def extract_text_from_pdf(file_path: str) -> str:
    text = ""

    document = pymupdf.open(file_path)

    for page in document:
        text += page.get_text()

    document.close()

    return text