FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 libreoffice-writer texlive-latex-extra texlive-fonts-recommended fonts-liberation python3-fitz tesseract-ocr-eng && rm -rf /var/lib/apt/lists/*
COPY convert.py /opt/convert.py
USER 65534:65534
ENV HOME=/tmp TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata
WORKDIR /tmp
ENTRYPOINT ["timeout","-k","1","25","python3","/opt/convert.py"]
