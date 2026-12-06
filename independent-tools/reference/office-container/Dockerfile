# Qualification image only. Production requires pinned base digest, SBOM and runtime review.
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress poppler-utils python3 fonts-liberation && rm -rf /var/lib/apt/lists/*
COPY convert.py /opt/office/convert.py
ENV HOME=/tmp LANG=C.UTF-8
USER 65532:65532
ENTRYPOINT ["python3","/opt/office/convert.py"]
