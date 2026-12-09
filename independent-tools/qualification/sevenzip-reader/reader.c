/* YorpHives bounded 7z reader. Never extract to a filesystem. */
#include <archive.h>
#include <archive_entry.h>
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#define M (1024u*1024u)
static struct archive *ar;
static struct archive_entry *entry;
static uint64_t total,remaining;
static unsigned headers,files;
static const char *error_message;
static int fail(const char *message){error_message=message;return -1;}
const char *yh_error(void){return error_message?error_message:"Archive processing failed";}
void yh_close(void){if(ar)archive_read_free(ar);ar=NULL;entry=NULL;total=remaining=0;headers=files=0;error_message=NULL;}
int yh_open(const unsigned char *data,uint32_t size){
 yh_close();
 if(!data||size<32||size>12*M||memcmp(data,"\x37\x7a\xbc\xaf\x27\x1c",6))return fail("Invalid 7z signature or size");
 ar=archive_read_new();if(!ar)return fail("Reader allocation failed");
 if(archive_read_support_filter_none(ar)!=ARCHIVE_OK||archive_read_support_format_7zip(ar)!=ARCHIVE_OK||archive_read_open_memory(ar,data,size)!=ARCHIVE_OK)return fail("Cannot open 7z archive");
 return 0;
}
int yh_next(void){
 if(!ar||remaining)return fail("Previous entry not fully read");
 for(;;){int rc=archive_read_next_header(ar,&entry);if(rc==ARCHIVE_EOF){if(archive_read_has_encrypted_entries(ar)>0)return fail("Encrypted archives are unsupported");return 0;}if(rc!=ARCHIVE_OK||!entry)return fail("Corrupt or unsupported 7z header");
 if(++headers>1000)return fail("Too many archive headers");
 const char *path=archive_entry_pathname_utf8(entry);if(!path||!path[0]||strlen(path)>240||archive_entry_is_encrypted(entry)!=0||archive_entry_hardlink(entry)||archive_entry_symlink(entry))return fail("Invalid, encrypted or linked entry");
 mode_t type=archive_entry_filetype(entry);if(type==AE_IFDIR){if(archive_entry_size(entry)!=0||archive_read_data_skip(ar)!=ARCHIVE_OK)return fail("Invalid directory");continue;}
 if(type!=AE_IFREG||!archive_entry_size_is_set(entry))return fail("Unsupported archive entry");
 int64_t size=archive_entry_size(entry);if(size<0||size>12*M||total+(uint64_t)size>32*M||++files>500)return fail("Archive expansion exceeds limits");
 remaining=(uint64_t)size;total+=remaining;return 1;}
}
const char *yh_path(void){return entry?archive_entry_pathname_utf8(entry):NULL;}
int yh_size(void){return entry?(int)archive_entry_size(entry):-1;}
int yh_read(unsigned char *buffer,uint32_t capacity){
 if(!ar||!entry||!buffer||!capacity||capacity>65536)return fail("Invalid read");
 la_ssize_t n=archive_read_data(ar,buffer,capacity);if(n<0)return fail("Archive decoding or checksum failed");
 if((uint64_t)n>remaining)return fail("Archive expansion differs from declared size");
 remaining-=(uint64_t)n;if(!n&&remaining)return fail("Truncated entry");return (int)n;
}
