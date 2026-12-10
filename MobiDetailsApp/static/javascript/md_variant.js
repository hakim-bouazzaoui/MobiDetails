function defgen_export(genome, vf_id, defgen_url, csrf_token) {
    // send header for flask-wtf crsf security
    $.ajaxSetup({
        beforeSend: function(xhr, settings) {
            if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
                xhr.setRequestHeader("X-CSRFToken", csrf_token);
            }
        }
    });
    $.ajax({
        type: "POST",
        url: defgen_url,
        data: {
            vfid: vf_id, genome: genome
        }
    })
    .done(function(html) {
        $('#defgen_modal_' + genome).html(html);
        $('#defgen_modal_' + genome).show();
    });
}


function litvar2(litvar_url, csrf_token) {
    //ajax for litvar
    if ($('#dbsnp_id').text() !== '') {
        // send header for flask-wtf crsf security
        $.ajaxSetup({
            beforeSend: function(xhr, settings) {
                if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
                    xhr.setRequestHeader("X-CSRFToken", csrf_token);
                }
            }
        });
        $.ajax({
            type: "POST",
            url: litvar_url,
            data: {
                rsid: $('#dbsnp_id').text()
            }
        })
        .done(function(html) {
            $("#litvar_data").replaceWith(html);
        });
    }
    else {
        $("#litvar_data").replaceWith('<div class="w3-margin w3-panel w3-pale-yellow w3-leftbar w3-display-container"><p><i>Unfortunately, this variant does not have a dbSNP ID, which is required by LitVar2 for PubMed citations.</i></p><div>');
    }
}


function frog(frog_url, static_path, csrf_token) {
    //ajax for litvar        // send header for flask-wtf crsf security
    $.ajaxSetup({
        beforeSend: function(xhr, settings) {
            if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
                xhr.setRequestHeader("X-CSRFToken", csrf_token);
            }
        }
    });
    $.ajax({
        type: "POST",
        url: frog_url,
        data: {
            hgnc_id: $('#hgnc_id').text(), hgvs_var: $('#hgvs_genomic_hg19_ncbi_nom').text()
        }
    })
    .done(function(frog_link) {
    if (frog_link !== 'error') {
      var population_table = $('#population_table').DataTable();
      var row_node = population_table.row
        .add([
          "<span class='w3-left-align'>FrOG link:</span>",
          "<span class='w3-left-align'><a href='" + frog_link + "' target='_blank'><img src='"+ static_path + "img/frog.png' height='30'/ alt='" + frog_link +"'></a></a></span>",
          // "<span class='w3-left-align'><a href='" + frog_link + "' target='_blank'>FrOG link</a></span>",
          "<em class='w3-small'>Direct link to the FrOG database if the variant is recorded there (registered users only)</em>"
        ])
        .draw()
        .node();
      $(row_node)
        .find('td')
        .addClass('w3-left-align')
        .css('vertical-align', 'middle');
      // redraw_dt('population_table', false);
    }
    });
}


function lovd(lovd_url, genome, chrom, g_name, csrf_token) {
    // ajax for LOVD
    //send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
    $.ajax({
        type: "POST",
        url: lovd_url,
        data: {
            genome: genome, chrom: chrom, g_name: g_name, c_name: $('#c_name').text(), gene: $('#gene_symbol').text(), ncbi_transcript: $('#nm_acc').text()
        }
    })
    .done(function(html) {
    // selector for datatable
    var population_table = $('#population_table').DataTable();
    // prepare js table from flask html tr
    var new_rows = html.split("$");
    // remove old tr and destroy datatable
    population_table
      .row($("#lovd_feature").parents('tr'))
      .remove()
      .draw()
      .destroy();
    // add new tr and rebuilt datatable
    $.each(new_rows, function(i, item){$('#population_table tbody').append(item);});

    // RNA and protein HGVS
    // get hidden fields in html response and print them in the nomenclature table
    if ($('#lovd_rna_hgvs').text() !== '') {
      // alert($('#lovd_rna_hgvs').html());
      // $('#hgvs_rna_nom').html($('#hgvs_rna_nom').html() + "<br />" + $('#lovd_rna_hgvs').html() + "<div class='w3-tag w3-round w3-blue' style='padding:3px'><div class='w3-tag w3-round w3-blue w3-border w3-border-white'>LOVD</div></div>");
      $('#hgvs_rna_lovd_nom').html($('#lovd_rna_hgvs').html());
      $('#rna_hgvs_lovd_tr').show();
      $('#lovd_rna_hgvs').empty();
      // $('#hgvs_p_name').html($('#hgvs_p_name').html() + "<br />" + $('#lovd_protein_hgvs').html() + "<div class='w3-tag w3-round w3-blue' style='padding:3px'><div class='w3-tag w3-round w3-blue w3-border w3-border-white'>LOVD</div></div>");
      $('#hgvs_np_lovd_nom').html($('#lovd_protein_hgvs').html());
      $('#prot_hgvs_lovd_tr').show();
      $('#lovd_protein_hgvs').empty();
      // $('#rna_hgvs_tr').show();
      var nomenclature_table = $('#nomenclature_table').DataTable();
      nomenclature_table
        .row($("#rna_hgvs_tr").parents('tr'))
        .remove()
        .draw()
        .destroy();
      redraw_dt('nomenclature_table', false);
    }

    redraw_dt('population_table', false);
    });
}


function intervar(intervar_url, csrf_token) {
    // ajax for intervar
    if ($('#dna_type').text() == 'substitution' && $('#segment_type').text() == 'exon' && $('#hgvs_p_name').text() != 'p.(?)' && $('#hgvs_p_name').text() != 'p.(Met1?)') {
        // send header for flask-wtf crsf security
        $.ajaxSetup({
            beforeSend: function(xhr, settings) {
                if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
                    xhr.setRequestHeader("X-CSRFToken", csrf_token);
                }
            }
        });
        $.ajax({
            type: "POST",
            url: intervar_url,
            data: {
                // genome: $('#genome_19').text(), chrom: $('#chrom_19').text(), pos: $('#pos_19').text(), ref: $('#ref_19').text(), alt: $('#alt_19').text(), gene:$('#gene_symbol').text()
        genome: $('#genome_38').text(), chrom: $('#chrom_38').text(), pos: $('#pos_38').text(), ref: $('#ref_38').text(), alt: $('#alt_38').text(), gene:$('#gene_symbol').text()
            }
        })
        .done(function(html) {
            $('#intervar_data').replaceWith(html);
      redraw_dt('population_table', true);
        });
    }
}


function genebe(genebe_url, csrf_token) {
    // ajax for genebe to get semi-automated ACMG classification
    // send header for flask-wtf crsf security
    $.ajaxSetup({
        beforeSend: function(xhr, settings) {
            if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
                xhr.setRequestHeader("X-CSRFToken", csrf_token);
            }
        }
    });
    $.ajax({
        type: "POST",
        url: genebe_url,
        data: {
      genome: $('#genome_38').text(), chrom: $('#chrom_38').text(), pos: $('#pos_38').text(), ref: $('#ref_38').text(), alt: $('#alt_38').text(), gene:$('#gene_symbol').text(), ncbi_transcript: $('#nm_acc').text()
        }
    })
    .done(function(html) {
        $('#genebe_data').replaceWith(html);
    redraw_dt('population_table', true);
    });
}


function spliceaivisual(spliceaivisual_url, static_path, caller, csrf_token) {
  // ajax for spliceaivisual
  // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
  $.ajax({
    type: "POST",
    url: spliceaivisual_url,
    data: {
      chrom: $('#chrom_38').text(), pos: $('#pos_38').text(), ref: $('#ref_38').text(), alt: $('#alt_38').text(), ncbi_transcript: $('#nm_acc').text(), strand: $('#strand').text(), variant_id: $('#variant_id').val(), gene_symbol: $('#gene_symbol').text(), caller: caller
    }
  })
  .done(function(spliceaivisual_response) {
    // $('#igv_com').replaceWith('<span></span>');
    if (spliceaivisual_response == '<p style="color:red">Bad params for SpliceAI-visual.</p>' || spliceaivisual_response == '<p style="color:red">SpliceAI-visual is currently not available for this transcript.</p>' || spliceaivisual_response == '<p style="color:red">Failed to establish a connection to the SpliceAI-visual server.</p>') {
      $('#igv_com').replaceWith(spliceaivisual_response);
      if ($('#morfee_table').length) {
        var options =
          {
            showNavigation: true,
            showRuler: true,
            showCenterGuide: true,
            showCursorTrackingGuide: true,
            //genome: 'hg38',
            locus: 'chr' + $('#chrom_38').text() + ':'+ $('#pos_38').text() + '-' + $('#pos_38').text(),
            reference: {
              id: "hg38",
              name: "Human (GRCh38/hg38)",
              fastaURL: static_path + "resources/genome/hg38.fa.gz",
              indexURL: static_path + "resources/genome/hg38.fa.gz.fai",
              compressedIndexURL: static_path + "resources/genome/hg38.fa.gz.gzi",
              cytobandURL: static_path + "resources/genome/cytoBandIdeo.txt.gz"
            },
            tracks: [
              {
                name: 'MANE transcripts',
                url: static_path + 'resources/mane/MANE.GRCh38.v1.0.refseq.bb',
                indexed: false,
                label: 'MANE transcripts',
              },
              {
                name: 'Refseq Genes',
                url: static_path + 'resources/genome/refGene.txt.gz',
                order: 1000000,
                indexed: false
              }
            ]
          };
        igv.createBrowser(document.getElementById('igv_div'), options)
          .then(function (browser) {
              igv.browser = browser;
              add_morfee_bed_track(static_path, 0)
          });
      }
    }
    // if (spliceaivisual_response == '<p style="color:red">Bad params for SpliceAI-visual.</p>') {
    //   $('#igv_com').replaceWith(spliceaivisual_response);
    // }
    // else if (spliceaivisual_response == '<p style="color:red">SpliceAI-visual is currently not available for this transcript.</p>') {
    //   $('#igv_com').replaceWith(spliceaivisual_response);
    // }
    // else if (spliceaivisual_response == '<p style="color:red">Failed to establish a connection to the SpliceAI-visual server.</p>') {
    //   $('#igv_com').replaceWith(spliceaivisual_response);
    // }
    else {
      $('#igv_com').replaceWith('<span></span>');
      $('#igv_desc').show();
      if (caller == 'automatic') {
        var options =
          {
            showNavigation: true,
            showRuler: true,
            showCenterGuide: true,
            showCursorTrackingGuide: true,
            //genome: 'hg38',
            locus: 'chr' + $('#chrom_38').text() + ':'+ $('#pos_38').text() + '-' + $('#pos_38').text(),
            reference: {
              id: "hg38",
              name: "Human (GRCh38/hg38)",
              fastaURL: static_path + "resources/genome/hg38.fa.gz",
              indexURL: static_path + "resources/genome/hg38.fa.gz.fai",
              compressedIndexURL: static_path + "resources/genome/hg38.fa.gz.gzi",
              cytobandURL: static_path + "resources/genome/cytoBandIdeo.txt.gz"
            },
            tracks: [
              { // compressed version
                name: 'SpliceAI WT ' + $('#nm_acc').text(),
                type: 'wig',
                format: 'bedGraph',
                url: static_path + 'resources/spliceai/transcripts/' + $('#nm_acc').text() + '.bedGraph.gz',
                indexURL: static_path + 'resources/spliceai/transcripts/' + $('#nm_acc').text() + '.bedGraph.gz.tbi',
                removable: false,
                label: 'SpliceAI raw scores for ' + $('#nm_acc').text(),
                roi: [{
                  name: $('#variant_id').text(),
                  url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '.bed',
                  indexed: false,
                  color: "rgba(0, 150, 50, 0.25)"
                }]
              },
              {
                name: 'SpliceAI MT ' + $('#nm_acc').text(),
                type: 'wig',
                format: 'bedgraph',
                url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '.bedGraph.gz',
                indexURL: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '.bedGraph.gz.tbi',
                removable: false,
                label: 'SpliceAI raw scores for ' + $('#nm_acc').text(),
                roi: [{
                  name: $('#variant_id').text(),
                  url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '.bed',
                  indexed: false,
                  color: "rgba(220, 20, 60, 0.25)"
                }]           
              },
              {
                name: 'Inserted nucleotides',
                type: 'wig',
                format: 'bedGraph',
                url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '_ins.bedGraph.gz',
                indexURL: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '_ins.bedGraph.gz.tbi',
                label: 'Insertion track',
                roi: [{
                  name: $('#variant_id').text(),
                  url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '_ins.bed',
                  indexed: false,
                  color: "rgba(220, 20, 60, 0.25)"
                }]
              },
              {
                name: 'MANE transcripts',
                url: static_path + 'resources/mane/MANE.GRCh38.v1.0.refseq.bb',
                indexed: false,
                label: 'MANE transcripts',
              },
              {
                name: 'Refseq Genes',
                url: static_path + 'resources/genome/refGene.txt.gz',
                order: 1000000,
                indexed: false
              }
            ]
          };
        igv.createBrowser(document.getElementById('igv_div'), options)
          .then(function (browser) {
              igv.browser = browser;
              if (spliceaivisual_response == 'full') {
                // load full transcript track
                add_full_gene_track(static_path);
              }
              if ($('#morfee_table').length) {
                // if we have morfeedb results we should have a bed describing ORFs
                add_morfee_bed_track(static_path, 3);
              }
          });
      }
      else if ($('#igv_div').length && igv.browser) {
        add_full_gene_track(static_path);
      }
      if ($('#spliceai_visual_full_gene').is(':hidden') && spliceaivisual_response == 'ok') {
        $('#spliceai_visual_full_gene').show();
      }
      else {
        $('#spliceai_visual_full_gene').hide();
      }
    }
  });
}


async function add_full_gene_track(static_path) {
  igv.browser.loadTrack({
    name: 'FULL MT SpliceAI ' + $('#nm_acc').text(),
    type: 'wig',
    format: 'bedGraph',
    url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '_full_transcript.bedGraph.gz',
    indexURL: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '_full_transcript.bedGraph.gz.tbi',
    label: 'SpliceAI raw scores for full mutant ' + $('#nm_acc').text(),
    removable: false,
    order: 3,
    roi: [{
      name: $('#variant_id').text(),
      url: static_path + 'resources/spliceai/variants/' + $('#variant_id').val() + '.bed',
      indexed: false,
      color: "rgba(220, 20, 60, 0.25)"
    }]
  });
  $('#full_transcript_download').html(' or <a href="' + escape(static_path) + 'resources/spliceai/variants/' + escape($('#variant_id').val()) + '_full_transcript.bedGraph.gz" target="_blank">full mutant transcript</a>');
  $('#spliceai_visual_full_wheel').html('<span></span>');
  $('html').css('cursor', 'default');
}


async function add_morfee_bed_track(static_path, position) {
  igv.browser.loadTrack({
    name: 'upORF: MORFEEDB',
    type: 'annotation',
    format: 'gtf',
    displayMode: "expanded",
    indexed: false,
    autoHeight: true,
    url: static_path + 'resources/morfeedb/variants/' + $('#variant_id').val() + '.gtf',
    label: 'MORFEEDB predicted upORFs for ' + $('#c_name').text(),
    removable: false,
    order: position,
    color: (feature) => {
      var transparency = 0.25
      if (feature.getAttributeValue("Kozak_strength") !== "NA" && feature.getAttributeValue("Kozak_strength") !== "na") {
        if ((feature.getAttributeValue("Kozak_strength") === "moderate" || feature.getAttributeValue("Kozak_strength") === "strong") && (feature.getAttributeValue("Kozak_score") > 0.6)) {
          transparency = 0.75
        }
      }
      if (feature.getAttributeValue("orfSNVs_type") === "uTIS") {
        type_pattern = /^overlapping/;
        // alert(feature.getAttributeValue("type_of_generated_ORF"));
        if (type_pattern.test(feature.getAttributeValue("type_of_generated_ORF"))) {
          return "rgba(153, 0, 0, ".concat(transparency, ")")
        }
        type_pattern = /^not_overlapping/;
        if (type_pattern.test(feature.getAttributeValue("type_of_generated_ORF"))) {
          return "rgba(39, 78, 245, ".concat(transparency, ")")
        }
        return "rgba(60, 179, 113, ".concat(transparency, ")")
      }
      if (feature.getAttributeValue("orfSNVs_type") === "uSTOP") {
        return "rgba(100, 100, 100, ".concat(transparency, ")")
      }
      if (feature.getAttributeValue("orfSNVs_type") === "new_uSTOP") {
        return "rgba(100, 100, 100, ".concat(transparency, ")")
      }
    }
  });
}


function modify_class(variant_id, mobiuser_id, modify_class_url, csrf_token) {
  // ajax to modify variant class
  $('html').css('cursor', 'progress');
  $('.w3-button').css('cursor', 'progress');
  $('.w3-modal').css('cursor', 'progress');
  $('#sub').prop('disabled', true);
  var html_comment = $("#acmg_comment").val().replace(/\r\n|\r|\n/g,"<br />");
  html_comment = escape(html_comment);
  // html_comment = html_comment.replace(/'/g,"\'");
  // alert(html_comment);
  // html_comment = encodeURIComponent(html_comment);
  var acmg = $("#acmg_select").val();
  var class_type = $("#class_type").val();
  // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
  $.ajax({
    type: "POST",
    url: modify_class_url,
    data: {
        variant_id: variant_id, acmg_select: acmg, acmg_comment: html_comment, class_type: class_type
    }
  })
  .done(function(tr_html) {
    var reg = /something went wrong with the addition of this annotation/;
    if (!reg.test(tr_html)) {
      // if (tr_html !== 'notok') {
      var re = /already_classified/;
      // alert("#" + mobiuser_id + "-" + acmg + "-" + variant_id);
      if ($("#" + mobiuser_id + "-" + acmg + "-" + variant_id + "-" + class_type).length > 0 ) {
        if (!re.test(tr_html)) {
            $("#" + mobiuser_id + "-" + acmg + "-" + variant_id + "-" + class_type).hide();
        }
        // else {
        //     $("#" + mobiuser_id + "-" + acmg + "-" + variant_id).css('font-weight', 'bold');
        // }
      }
      if ($("#already_classified").length > 0) {
        $("#already_classified").remove();
      }
      // var table_class = $('#class_table').DataTable();
      $('#class_table').DataTable().destroy();
      $("#class_table>tbody:last").append(unescape(tr_html));
      $("#" + mobiuser_id + "-" + acmg + "-" + variant_id + "-" + class_type).css('font-weight', 'bold');
      $("#acmg_comment").val('');
      if ($("#no_class").length > 0) {
        // $("#no_class").hide();
        $('#class_table').DataTable()
          .row($('#no_class'))
          .remove()
          .draw()
          .destroy();
      }
      if ($("#owner_username").text() == 'mobidetails' && $("#current_user").text() != 'mobidetails') {
        $("#owner_username").text($("#current_user").text());
      }
      redraw_dt('class_table', false);
    }
    else {
      $("#message_return").html(tr_html);
    }
    $('html').css('cursor', 'default');
    $('.w3-button').css('cursor', 'default');
    $('.w3-modal').css('cursor', 'default');
    $('#sub').prop('disabled', false);
    $("#modify_class_modal").hide();
  });
}


function remove_class(variant_id, mobiuser_id, acmg_class, class_type, remove_class_url, csrf_token) {
  // ajax to remove variant class
  // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
  $.ajax({
    type: "POST",
    url: remove_class_url,
    data: {
        variant_id: variant_id, acmg_class: acmg_class, class_type: class_type
    }
  })
  .done(function(return_code) {
    if (return_code == 'ok') {
    $('#class_table').DataTable()
      .row($("#" + mobiuser_id + "-" + acmg_class + "-" + variant_id + "-" + class_type))
      .remove()
      .draw();
      // $("#"+mobiuser_id+"-"+acmg_class+"-"+variant_id).remove();
    }
    else {
        $("#message_return").html(return_code);
    }
  });
}


function send_var_message(url, csrf_token) {
  // ajax to send email
  var html_message = $("#message_body").val().replace(/\r\n|\r|\n/g,"<br />");
  // alert(html_message);
  $('html').css('cursor', 'progress');
  $('.w3-button').css('cursor', 'progress');
  $('.w3-modal').css('cursor', 'progress');
  $('#sub_message').prop('disabled', true);
  // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
    $.ajax({
      type: "POST",
      url: url,
      data: {
        receiver_id: $("#receiver_id").val(), message: html_message, message_object: $("#message_object").text()
      }
    })
    .done(function(return_code) {
      $("#message_return").html(return_code);
      $('html').css('cursor', 'default');
      $('.w3-button').css('cursor', 'default');
      $('.w3-modal').css('cursor', 'default');
      $("#message_modal").hide();
      $('#sub_message').prop('disabled', false);
    });
}


function run_spip(url, variant_id, csrf_token) {
    // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
  $.ajax({
      type: "POST",
      url: url,
      data: {
          gene_symbol: $('#gene_symbol').text(), nm_acc: $('#nm_acc').text(), c_name: $('#c_name').text(), variant_id: variant_id
      }
  })
  .done(function(spip_result) {
    $("#spip").html(spip_result);
    datatable = $('#spip_summary').DataTable({
      responsive: true,
      dom: 't',
      "order": [],
      buttons: [
            'copy', 'excel', 'pdf'
      ]
    });
    if ($('#spip_interpretation').html() !== 'Not available') {
      datatable = $('#spip_full').DataTable({
        responsive: true,
        dom: 't',
        pageLength: 25,
        "order": []
      });
    }
  });
}

function redraw_dt(dtid, destroy) {
  if (destroy) {
    $('#' + dtid).DataTable().destroy();
  } 
  $('#' + dtid).DataTable({
    responsive: true,
    dom: 't',
    "pageLength": 25,
    "order": []
  });
}

function clingen_evrepo(clingen_evrepo_api_url, variant, contact_url) {
  $.ajax({
    type: "GET",
    url: clingen_evrepo_api_url + "interpretations?hgvs=" + encodeURIComponent(variant),
  })
  .done(function(jsonResponse) {
    if ($.isEmptyObject(jsonResponse.variantInterpretations)) {
      $('#clingen_evrepo').replaceWith("This variant has not yet been assessed by the ClinGen experts groups.");
    }
    else if (! $.isEmptyObject(jsonResponse.variantInterpretations[0].guidelines[0].outcome.label)) {
      var clingen_evrepo_url = jsonResponse.variantInterpretations[0]['@id']
      $('#clingen_evrepo').replaceWith("<a href='" + clingen_evrepo_url.replace("/api/", "/ui/") + "' target='_blank'>" + jsonResponse.variantInterpretations[0].guidelines[0].outcome.label + "</a>");
    }
    else {
      $('#clingen_evrepo').replaceWith("Error when parsing the data from ClinGen: you may want to warn an admin (<a href='" + contact_url + "' target = '_blank'>contact</a>)");
    }
    redraw_dt('population_table', true);
  })
  .fail(function() {
    $('#clingen_evrepo').replaceWith("The ClinGen website is unreachable for some reason.");
    redraw_dt('population_table', true);
  });
}

function spliceai_lookup(spliceai_lookup_url, csrf_token) {
  // ajax for spliceai lookup
  // send header for flask-wtf crsf security
  $.ajaxSetup({
    beforeSend: function(xhr, settings) {
      if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
        xhr.setRequestHeader("X-CSRFToken", csrf_token);
      }
    }
  });
  $.ajax({
    type: "POST",
    url: spliceai_lookup_url,
    data: {
      variant: "chr" + $('#chrom_38').text() + "-" + $('#pos_38').text() + "-" + $('#ref_38').text() + "-" + $('#alt_38').text(), transcript: $('#nm_acc').text()
    }
  })
  .done(function(spliceai_result) {
  var re = /spliceAI lookup API/;
  if (!re.test(spliceai_result)) {
    var spliceai_split = spliceai_result.split(';');
    $("#spliceai_lookup_ag").html(spliceai_lookup_html(spliceai_split[0]));
    $("#spliceai_lookup_al").html(spliceai_lookup_html(spliceai_split[1]));
    $("#spliceai_lookup_dg").html(spliceai_lookup_html(spliceai_split[2]));
    $("#spliceai_lookup_dl").html(spliceai_lookup_html(spliceai_split[3]));
    $("#spliceai_lookup_ag_tr").show();
    $("#spliceai_lookup_al_tr").show();
    $("#spliceai_lookup_dg_tr").show();
    $("#spliceai_lookup_dl_tr").show();
  }
  else {
    $("#spliceai_lookup_ag").html(spliceai_result);
    $("#spliceai_lookup_ag_tr").show();
  }
  if ($.fn.DataTable.isDataTable('#splicing_table')) {
    redraw_dt('splicing_table', true);
  }
  else {
    redraw_dt('splicing_table', false);
  }
  $('#splicing_table').show();
  $('#spliceai_lookup_wheel').empty();
  $('#spliceai_lookup_button').hide();
  $('html').css('cursor', 'default');
  });
}

function spliceai_lookup_html(spliceai_str) {
  var split_str = spliceai_str.split(" ");
  var totest = parseFloat(split_str[0]);
  if (!isNaN(totest)) {
    if (totest < 0.2) {color_style = '#00A020'}
    else if (totest > 0.8) {color_style = '#FF0000'}
    else if (totest > 0.5) {color_style = '#FF6020'}
    else if (totest > 0.2) {color_style = '#FFA020'}
    return '<span style="color:' + color_style + ';">' + split_str[0] + '</span>&nbsp;<span>' + split_str[1]+ '</span>';
  }
  return spliceai_str;
}

function submit_create_var_g(create_g_url, api_key, current_id, csrf_token) {
  // send header for flask-wtf crsf security
  $.ajaxSetup({
      beforeSend: function(xhr, settings) {
          if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
              xhr.setRequestHeader("X-CSRFToken", csrf_token);
          }
      }
  });
  $.ajax({
      type: "POST",
      url: create_g_url,
      data: {
          variant_ghgvs: $('#hgvs_strict_genomic_hg38').text() , gene_hgnc: $('#gene_symbol').text(), caller: 'cli', api_key: api_key
      }
  })
  .done(function(var_json) {
    if (var_json.mobidetails_error) {
      $('#result_display').html(var_json.mobidetails_error)
    }
    else if (parseInt(current_id) !== parseInt(var_json.mobidetails_id)) {
      $('#result_display').html("<a href='" + var_json.url + "' target='_blank'>Check this variant on the canonical isoform</a>")
    }
    else {
      $('#result_display').html("Mapping this variant on the canonical isoform of <em>" + encodeURIComponent($('#gene_symbol').text()) + "</em> is not possible.");
    }
  });
}

function clinvar_watch(vf_id, operation, watch_url, csrf_token) {
  var swal_title = 'Add this variant to your clinvar watch list';
  var swalt_text = 'This list of variants will be checked against each new release of ClinVar, and significant changes will be reported by email to you';
  var swal_confirm = 'Yes, add it!';
  var swal_done = 'This pop-up will close automatically.';
  if (operation === 'remove') {
      var swal_title = 'Remove this variant from your clinvar watch list';
      var swalt_text = 'You can add it again later if needed';
      var swal_confirm = 'Yes, remove it!';
  }
  Swal.fire({
    title: swal_title,
    text: swalt_text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#3085d6',
    cancelButtonColor: '#d33',
    confirmButtonText: swal_confirm
  }).then((result) => {
  if (result.isConfirmed) {
    // send header for flask-wtf crsf security
    $.ajaxSetup({
      beforeSend: function(xhr, settings) {
        if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
            xhr.setRequestHeader("X-CSRFToken", csrf_token);
        }
      }
    });
    $.ajax({
      type: "POST",
      url: watch_url,
      data: {
        vf_id: vf_id, marker: $('#clinvar_watch_span').attr('name'), clinvar_watch: 1
      }
    })
    .done(function() {
      if ($('#clinvar_watch_span').attr('name') === 'mark') {
        $('#clinvar_watch_span').on('click', function() {clinvar_watch(vf_id , 'remove', watch_url, csrf_token)});
        $('#clinvar_watch').toggleClass('fa-heart fa-heart-o');
        $('#clinvar_watch_span').attr('title', 'Unwatch this variant!');
        $('#clinvar_watch_span').attr('name', 'unmark');
        $('#clinvar_watch_heart').show();          
      }
      else {
        $('#clinvar_watch_span').on('click', function() {clinvar_watch(vf_id , 'add', watch_url, csrf_token)});
        $('#clinvar_watch').toggleClass('fa-heart-o fa-heart');
        $('#clinvar_watch_span').attr('title', 'Watch this variant!');
        $('#clinvar_watch_span').attr('name', 'mark');
        $('#clinvar_watch_heart').hide();
      }
    });
    Swal.fire({
              title: 'Done!',
              html: swal_done,
      timer: 1000,
      timerProgressBar: true,
      didOpen: () => {
        Swal.showLoading()
      },
    });
      }
  })
}

function mobideep(mobideep_url, input_scores, graph_position, mobideep_label, csrf_token) {
  // ajax for mobideep
  // send header for flask-wtf crsf security
  // $("#mobideep_score").html(mobideep_url + input_scores);
  $.ajaxSetup({
      beforeSend: function(xhr, settings) {
          if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
              xhr.setRequestHeader("X-CSRFToken", csrf_token);
          }
      }
  });
  $.ajax({
    type: "POST",
    url: mobideep_url,
    data: {
      mobideep_input_scores: input_scores
    }
  })
  .done(function(html) {
    // add mobideep score in table
    $("#mobideep_score").html(html);
    if ($.fn.DataTable.isDataTable('#noncoding_table')) {
      redraw_dt('noncoding_table', true);
    }
    // update region thresholds with current score on graph
    var raw_score = $('#mobideep_raw').text();
    mobideepChart.data.datasets.forEach((dataset) => {
      if (dataset.label === mobideep_label) {
          // alert(dataset.data[1]);
          dataset.data[graph_position] = raw_score;
      }
    });
    mobideepChart.update();
  });
  $("#mobideep_tr").show();
}


function clingen_id(clingen_reg_url, hgvs_g, mavedb_url, static_path) {
  // ajax for clingenID
  // alert(clingen_reg_url + 'allele?hgvs=' + encodeURIComponent(hgvs_g));
  $.ajax({
      type: "GET",
      url: clingen_reg_url + 'allele?hgvs=' + encodeURIComponent(hgvs_g),
  })
  .done(function(json_object) {
  // add ClingenID in Nomenclature table
  // returned object is already a JSON object
  if (typeof json_object["@id"] === "string") {
    // const clingen_url = json_object["@id"];
    const clingen_id = json_object["@id"].split('/').filter(Boolean).pop();
    var clingen_regexp = /^CA\d+$/;
    // sometimes ID is kindof weird e.g. https://reg.genome.network/allele?hgvs=NC_000007.14%3Ag.55174796_55174798delinsAAC
    if (clingen_id.match(clingen_regexp)) {
      // alert(JSON.stringify({"clingenAlleleIds": [clingen_id]}));
      // check if mavemd has got some results for us
      $.ajax({
        type: "POST",
        url: "https://api.mavedb.org/api/v1/variants/clingen-allele-id-lookups",
        contentType: "application/json; charset=utf-8",
        data: JSON.stringify({"clingenAlleleIds": [clingen_id]})
      })
      .done(function(mavemd_json) {
        // ?searchType=clinGenAlleleId&search=
        if (mavemd_json[0]["exactMatch"] !== null) {
          $("#clingen_id").html("<a href = 'https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_canonicalid?canonicalid=" + clingen_id + "' rget='_blank'><span>" + clingen_id + "</span></a>&nbsp;&nbsp;&nbsp;&nbsp;<span><a href='" + mavedb_url + "variants/" + clingen_id + "' target='_blank'><img src='"+ static_path + "img/mavemd-logo.png' height='30'/></a></span>");
        }
        else {
          $("#clingen_id").html("<a href = 'https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_canonicalid?canonicalid=" + clingen_id + "' rget='_blank'><span>" + clingen_id + "</span></a></span>");
        }
      })
      .fail(function() {
        $("#clingen_id").html("<a href = 'https://reg.clinicalgenome.org/redmine/projects/registry/genboree_registry/by_canonicalid?canonicalid=" + clingen_id + "' rget='_blank'><span>" + clingen_id + "</span></a></span>");
      });
      if ($.fn.DataTable.isDataTable('#nomenclature_table')) {
        redraw_dt('nomenclature_table', true);
      }
      $("#clingen_tr").show();
    }
  }
  });
}


// =========================================
// Missense-visual - from JMDSA made with Lumo2
// =========================================
// =========================================
// Missense-visual - GLOBAL VARIABLES TO STORE DATA (CACHED AFTER FIRST LOAD)
// =========================================
let gnomad_data_global = [];
let clinvar_data_global = [];
let ms_visual_url_global = '';

// =========================================
// HELPER: VALIDATE INTEGER INPUT
// =========================================
function validateInteger(value, defaultVal = 0) {
  const num = parseInt(value, 10);
  if (isNaN(num)) {
    console.warn(`Invalid integer input: "${value}", using default: ${defaultVal}`);
    return defaultVal;
  }
  return num;
}

// =========================================
// CALCULATE MEDIAN VALUE
// =========================================
function calculateMedian(array) {
  if (array.length === 0) return null;
  
  const sorted = [...array].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  
  // Even length: average of two middle values
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  
  // Odd length: middle value
  return sorted[mid];
}

// =========================================
// MAIN INITIALIZATION FUNCTION (CALL ON PAGE LOAD)
// =========================================
function init_missense_visual(url, csrf_token) {
  ms_visual_url_global = url;
  // Hide result div, show loading indicator
  $("#missense_visual_div").hide();
  $("#missense_visual_wait").show();
  
  fetch_gnomad_and_clinvar(csrf_token);
}

// =========================================
// FETCH DATA VIA AJAX (CALLED ONLY ONCE)
// =========================================
function fetch_gnomad_and_clinvar(csrf_token) {
  const ajax_params = {
    chrom: $('#chrom_38').text(),
    refseq: $('#nm_acc').text(),
    enst: $('#enst').text(),
    strand: $('#strand').text(),
    gene_symbol: $('#gene_symbol').text(),
    dataset: 'gnomad'
  };

  // AJAX 1: Fetch gnomAD data
  // send header for flask-wtf crsf security
  $.ajaxSetup({
      beforeSend: function(xhr, settings) {
          if (!/^(GET|HEAD|OPTIONS|TRACE)$/i.test(settings.type) && !this.crossDomain) {
              xhr.setRequestHeader("X-CSRFToken", csrf_token);
          }
      }
  });
  $.ajax({
    type: "POST",
    url: ms_visual_url_global,
    data: ajax_params,
    dataType: "json"
  })
  .done(function(gnomad_data) {
    gnomad_data_global = gnomad_data;
    console.log(`Loaded ${gnomad_data_global.length} gnomAD variants`);
    // console.log('gnomad_filter_value: ' + $('#gnomad_filter_value').val())
    if (gnomad_data_global.length > 50000) {
      $('#gnomad_filter_value').val(100);
    }
    else if (gnomad_data_global.length > 10000) {
      $('#gnomad_filter_value').val(10);
    }
    else if (gnomad_data_global.length > 1000) {
      $('#gnomad_filter_value').val(1);
    }
    else {
      $('#gnomad_filter_value').val(0);
    }
    // Set dataset for ClinVar query
    ajax_params.dataset = 'clinvar';
    
    if (gnomad_data_global.length > 0) {
        // AJAX 2: Fetch ClinVar data
        $.ajax({
        type: "POST",
        url: ms_visual_url_global,
        data: ajax_params,
        dataType: "json"
        })
        .done(function(clinvar_data) {
        clinvar_data_global = clinvar_data;
        // console.log('--' + $('#clinvar_filter_dropdown').val() + '--');
        if (clinvar_data_global.length > 10000 && $('#clinvar_filter_dropdown').val() === null) {
            $('#clinvar_filter_dropdown').val(2);
        }
        else if (clinvar_data_global.length > 1000 && $('#clinvar_filter_dropdown').val() === null) {
            $('#clinvar_filter_dropdown').val(1);
            // console.log(`Loaded ${clinvar_data_global.length} ClinVar variants`);
        }
        else {
            $('#clinvar_filter_dropdown').val(0);
        }
        console.log(`Loaded ${clinvar_data_global.length} ClinVar variants`);
        
        // First render with default parameters
        const predictor = $('#predictor_dropdown').val() || 'revel';
        const filter_field = $('#gnomad_filter_dropdown').val() || 'AC_joint';
        const filter_threshold = validateInteger($('#gnomad_filter_value').val(), 0);
        
        render_missense_graph(predictor, filter_field, filter_threshold);
        })
        .fail(function(xhr, status, error) {
        console.error("Error fetching ClinVar data:", error);
        alert("Failed to load ClinVar data. Please try again.");
        });
    }
    else {
        console.warn("No gnomAD data");
        $("#missense_visual_wait").hide();
        $('#missense_visual_div').show();
        $('#update_ms_visual_form_div').hide();
        $('#missense_visual_graph').hide();
        $('#no_data_alert').html('<span><strong>Missense-visual could not find any data for this transcript</strong></span>');
        $('#no_data_alert').show();
    }
  })
  .fail(function(xhr, status, error) {
    console.error("Error fetching gnomAD data:", error);
    alert("Failed to load gnomAD data. Please try again.");
  });
}

// =========================================
// RENDER GRAPH WITHOUT AJAX (FAST RE-RENDER)
// =========================================
function render_missense_graph(predictor, filter_field, filter_threshold) {
  // deal with uniprot domain if present
  let target_domain = null;
  // console.log("domaine name length: ", $('#domain_name_1').length);
  // console.log("domaine start length: ", $('#domain_start_1').length);
  // console.log("domaine end length: ", $('#domain_end_1').length);
  if ($('#domain_name_1').length && $('#domain_start_1').length && $('#domain_end_1').length) {
    target_domain = {
      name: $('#domain_name_1').text(),
      start: parseInt($('#domain_start_1').text()),
      end: parseInt($('#domain_end_1').text())
    }
  }
  // console.log("target_domain: ", target_domain);
  // Show loading indicator for quick feedback
  $("#missense_visual_wait").show();
  $("#missense_visual_div").fadeOut(200, function() {
    setTimeout(() => {
      // Collect ALL score values for dynamic y-axis range calculation
      let all_scores = [];
      // Process gnomAD data with filtering
      let x_gnomad = [], y_gnomad = [], texts_gnomad = [], color_vals_raw = [];
      let gnomad_count = 0, clinvar_count = 0;
      
      for (const v of gnomad_data_global) {
        const filter_value = parseFloat(v[filter_field]) || 0;
        const threshold = parseFloat(filter_threshold) || 0;
        
        // Apply threshold filter
        if (filter_value > threshold) {
          if (v[predictor]) {
            const pred_score = parseFloat(v[predictor]);
            
            x_gnomad.push(parseInt(v.aa_position));
            y_gnomad.push(pred_score);
            color_vals_raw.push(filter_value);
            all_scores.push(pred_score);  // Track for y-axis range
            
            texts_gnomad.push(
              `Variant: ${v.aa_change}<br>${predictor} score: ${pred_score.toFixed(3)}<br>gnomAD:<br>Allele count joint: ${v.AC_joint || 0}<br>Allele count genomes: ${v.AC_genomes || 0}<br># homozygous joint: ${v.nhomalt_joint || 0}<br># homozygous genomes: ${v.nhomalt_genomes || 0}`
            );
            gnomad_count++;
          }
        }
      }
      // Calculate median AFTER filtering
      const median_score_gnomad = calculateMedian(all_scores);
      // Check if any variants remain after filtering
      if (color_vals_raw.length === 0) {
        // console.log(predictor);
        if (predictor !== 'revel') {
          // hide graph and form
          $('#missense_visual_graph').hide();
          $('#update_ms_visual_form_div').hide();
          // Insertion: Show div first so it exists in DOM
          $('#missense_visual_div').show();
          
          // Insertion: Ensure graphDiv exists even if empty
          if (!document.getElementById('missense_visual_graph')) {
              $('#missense_visual_div').append('<div id="missense_visual_graph"></div>');
          }
          $('#no_data_text').text(`No variants match the current filter criteria ${predictor}.`);
          $('#no_data_alert').show();
          $('#missense_visual_wait').hide();
          
          return
        } else {
          // no REVEL data, switch to CADD
          $('#predictor_dropdown').val('cadd');
          render_missense_graph('cadd', filter_field, filter_threshold);
          // // For REVEL too, display a clear message
          // $('#missense_visual_div').html(
          //     `<div class="w3-margin w3-panel w3-leftbar">
          //         No variant found for REVEL with these filtering criteria.
          //     </div>`
          // ).show();
        }
        
        console.warn('No variants match the current filter criteria');
        $("#missense_visual_wait").hide();
        return;
      }
      $('#no_data_alert').hide();

      // console.log(`${gnomad_count} gnomAD variants passed filter (threshold: ${threshold})`);
      
      // Create log values for color mapping
      const color_vals_log = color_vals_raw.map(v => Math.log10(v + 1e-9));
      const min_log = Math.min(...color_vals_log);
      const max_log = Math.max(...color_vals_log);
      
      // Process ClinVar data (no filtering)
      let x_clinvar = [], y_clinvar = [], texts_clinvar = [];
      const clinvar_star = {
        'no_assertion_criteria_provided': 0,
        'no_classification_provided': 0,
        'no_classification_for_the_individual_variant': 0,
        'criteria_provided,_single_submitter': 1,
        'criteria provided,_conflicting_classifications': 1,
        'criteria_provided,_multiple_submitters,_no_conflicts': 2,
        'reviewed_by_expert_panel' : 3,
        'practice_guideline': 4
      };
      const clinvar_filter = parseFloat($('#clinvar_filter_dropdown').val() || 0);
      const clinvar_urls = [];
      for (const v of clinvar_data_global) {
        if (v[predictor] && v.aa_position) {
          if (parseFloat(clinvar_star[v.CLNREVSTAT]) >= clinvar_filter) {
            const clinvar_score = parseFloat(v[predictor]);
            x_clinvar.push(parseInt(v.aa_position));
            y_clinvar.push(clinvar_score);
            all_scores.push(clinvar_score);  // Track for y-axis range

            const clinvar_url = (v.variant_id) ? `https://www.ncbi.nlm.nih.gov/clinvar/variation/${v.variant_id}` : 'unknown';
            clinvar_urls.push(clinvar_url); 

            texts_clinvar.push(
              `Variant: ${v.aa_change}<br>` +
              `${predictor} score: ${clinvar_score}<br>` +
              `CLNDN: ${v.CLNDN || 'N/A'}<br>` +
              `CLNREVSTAT: ${v.CLNREVSTAT || 'N/A'}<br>` +
              `CLNSIG: ${v.CLNSIG || 'N/A'}<br><br>` +
              `<span style="color:#8B0000;text-decoration:underline;">
                Click to see this variant on ClinVar →
              </span>`
            );
            // texts_clinvar.push(
            //   `Variant: ${v.aa_change}<br>${predictor} score: ${clinvar_score}<br>CLNDN: ${v.CLNDN || 'N/A'}<br>CLNREVSTAT: ${v.CLNREVSTAT || 'N/A'}<br>CLNSIG: ${v.CLNSIG || 'N/A'}`
            // );
            clinvar_count++;
          }
        }
      }
      // Calculate median AFTER filtering
      const median_score_clinvar = calculateMedian(y_clinvar);
      // Add target variant score to range calculation
      const target_pos = parseInt($("#aa_position_start").text());
      const target_score = parseFloat($('#' + predictor + '_score').text());
      all_scores.push(target_score);

      // Calculate dynamic y-axis range from ALL scores
      const y_min = Math.min(...all_scores);
      const y_max = Math.max(...all_scores);
      const y_range = y_max - y_min;
      
      // Add padding (5% margin on top and bottom) to prevent points touching edges
      const y_min_pad = y_min - (y_range * 0.05);
      const y_max_pad = y_max + (y_range * 0.05);


      // Generate dynamic ticks based on data range
      const max_ac = Math.max(...color_vals_raw);
      const dynamic_ticks = [1, 10, 100, 1000, 10000, 100000].filter(t => t <= max_ac);
      const dynamic_tickvals = dynamic_ticks.map(x => Math.log10(x));
      const dynamic_ticktext = dynamic_ticks.map(String);
      
      // Build trace 1: gnomAD variants
      const trace1 = {
        x: x_gnomad,
        y: y_gnomad,
        mode: 'markers',
        type: 'scatter',
        name: `gnomAD variants (${gnomad_count})`,
        marker: {
          size: 8,
          color: color_vals_log,
          colorscale: 'YlGnBu',
          reversescale: true,
          cmin: min_log,
          cmax: max_log,
          opacity: 1,
          line: { color: 'LightGray', width: 0.5 },
          colorbar: {
            title: filter_field,
            titleside: 'right',
            tickmode: 'array',
            tickvals: dynamic_tickvals,
            ticktext: dynamic_ticktext,
            len: 0.6,
            thickness: 12,
            x: 1.04,
            y: 0.4,
            xpad: 5
          }
        },
        hovertemplate: '<b>%{text}</b><extra></extra>',
        text: texts_gnomad
      };
      
      // Build trace 2: ClinVar P/LP variants
      const trace2 = {
        x: x_clinvar,
        y: y_clinvar,
        mode: 'markers',
        type: 'scatter',
        name: `ClinVar P/LP variants (${clinvar_count})`,
        marker: {
          size: 10,
          color: '#8B0000',
          symbol: 'diamond',
          opacity: 0.9,
          line: { color: 'White', width: 1 }
        },
        hovertemplate: '%{text}<extra></extra>',
        text: texts_clinvar        
      };
      
      // Build trace 3: Target variant (highlighted)
      const target_name = $('#hgvs_p_name').text();
      
      const trace3 = {
        x: [target_pos],
        y: [target_score],
        mode: 'markers',
        type: 'scatter',
        name: target_name,
        marker: {
          size: 24,
          color: 'gold',
          symbol: 'star',
          line: { color: 'White', width: 2 }
        },
        text: `Variant: ${target_name}<br>${predictor} score: ${target_score}`,
        hoverinfo: 'text'
      };

      // Build shapes array for medianes
      const shapes = [];
      const finalTraces = [trace1, trace2, trace3];
      
      if (median_score_gnomad !== null) {
        shapes.push({
          type: 'line',
          xref: 'paper',
          yref: 'y',
          x0: 0,
          y0: median_score_gnomad,
          x1: 1,
          y1: median_score_gnomad,
          line: {
            color: 'blue',
            width: 2,
            dash: 'dash'
          },
          layer: 'above'  // Draw above data points
        });
        // Hidden trace for legend only (don't show visually)
        const trace_legend_gnomad = {
          x: [NaN],  // No actual data point
          y: [NaN],
          mode: 'lines',
          type: 'scatter',
          name: `gnomAD median (${median_score_gnomad?.toFixed(3)})`,
          line: {
            color: 'blue',
            width: 2,
            dash: 'dash'
          },
          hoverinfo: 'none',
          showlegend: true,
          visible: true
        };
        finalTraces.push(trace_legend_gnomad);
      
      }
      
      if (median_score_clinvar !== null) {
        shapes.push({
          type: 'line',
          xref: 'paper',
          yref: 'y',
          x0: 0,
          y0: median_score_clinvar,
          x1: 1,
          y1: median_score_clinvar,
          line: {
            color: '#8B0000',
            width: 2,
            dash: 'dash'
          },
          layer: 'above'  // Draw above data points
        });
        // Hidden trace for legend only (don't show visually)
        const trace_legend_clinvar = {
          x: [NaN],
          y: [NaN],
          mode: 'lines',
          type: 'scatter',
          name: `ClinVar median (${median_score_clinvar?.toFixed(3)})`,
          line: {
            color: '#8B0000',
            width: 2,
            dash: 'dash'
          },
          hoverinfo: 'none',
          showlegend: true,
          visible: true
        };
        finalTraces.push(trace_legend_clinvar);
      }

      const containerWidth = document.getElementById('missense_visual_div').parentElement.offsetWidth; // fallback
      // Build layout
      const layout = {
        title: `Missense visual for ${predictor} score<br><sup>Threshold: ${filter_field}  > ${filter_threshold}</sup>`,
        width: containerWidth - 40,
        xaxis: {
          title: { text: 'Amino acid position' },
          zeroline: true,
          automargin: true
        },
        yaxis: {
          title: { text: `${predictor} score` },
          range: [y_min_pad, y_max_pad],  // DYNAMIC based on data min/max
          autorange: false,  // Disable auto-range when using manual range
          automargin: true
        },
        showlegend: true,
        shapes: shapes,
        annotations: target_domain ? [{ // render UNPROT domain name above the graph
          x: (target_domain.start + target_domain.end) / 2,
          y: 1.02,
          xref: 'x',
          yref: 'paper',
          text: `<b>${target_domain.name}</b>`,
          showarrow: false,
          font: { size: 12, color: '#6d4aff', weight: 'bold' },
          align: 'center'
        }] : [],
        legend: {
          x: 1,
          xanchor: 'left',
          y: 1,
          yanchor: 'top'
        },
        margin: { l: 50, r: 100, t: 60, b: 50 },
        paper_bgcolor: 'white',
        plot_bgcolor: 'white',
        hoverlabel: {
          bgcolor: 'white',
          font: { size: 12 }
        }
      };

      // =========================================
      // Show UNIPROT domain
      // =========================================
      if (target_domain) {
        // Transparent rectangle under the graph to indicate domain position
        shapes.push({
            type: 'rect',
            xref: 'x',
            yref: 'paper',
            x0: target_domain.start,
            x1: target_domain.end,
            y0: 0,
            y1: 1,
            fillcolor: '#6d4aff',
            opacity: 0.15,
            line: {
            width: 2,
            color: '#6d4aff',
            dash: 'dot'
            },
            layer: 'below'
        });
        // small bar under the graph to indicate domain position
        shapes.push({
          type: 'rect',
          xref: 'x',
          yref: 'y',
          x0: target_domain.start,
          x1: target_domain.end,
          y0: y_min_pad,
          y1: y_min_pad + (y_range * 0.05),
          fillcolor: '#6d4aff',
          opacity: 0.8,
          line: { width: 0 },
          layer: 'below'
        });
        
        // Annotation showing the domain name above the graph
        layout.annotations = [{
            x: (target_domain.start + target_domain.end) / 2,
            y: 1.02,  // Just above the top of the plot
            xref: 'x',
            yref: 'paper',
            text: `<b>${target_domain.name}</b>`,
            showarrow: false,
            font: {
            size: 12,
            color: '#6d4aff',
            weight: 'bold'
            },
            align: 'center'
        }];
      }

      const graphDiv = document.getElementById('missense_visual_graph');
      // purge listeners
      Plotly.purge(graphDiv);

      // Render Plotly graph
      Plotly.newPlot('missense_visual_graph', finalTraces, layout);
      // Hide loading indicator, show graph
      $("#missense_visual_wait").hide();
      $(this).fadeIn(300);
      // activate click on clinvar hover to trigger redirect to clinvar page
      graphDiv.on('plotly_click', function(data) {
        const point = data.points[0];
        // Check clinvar trace (index 1 in finalTraces)
        if (point.curveNumber === 1 && clinvar_urls[point.pointIndex]) {
          const url = clinvar_urls[point.pointIndex];
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      });
      if ($('#missense_visual_graph').is(":hidden")) {
        $('#missense_visual_graph').show();
        $('#update_ms_visual_form_div').show();
      }
      // console.log('Test clic ClinVar:', {
      //   nbUrls: clinvar_urls.length,
      //   firstUrl: clinvar_urls[0]
      // });
    }, 50); // Small delay for smooth UX
  });
}




function myAccFunc(acc_id, icon_id) {
    // adapted from https://www.w3schools.com/w3css/tryit.asp?filename=tryw3css_sidebar_accordion
    var x = document.getElementById(acc_id);
    if (x.className.indexOf("w3-show") == -1) {
        // x.className += " w3-show";
        $('#' + acc_id).removeClass("w3-hide").addClass("w3-show");
        x.previousElementSibling.className += " w3-blue";
        $('#' + icon_id).removeClass("fa-caret-right").addClass("fa-caret-down");
    } else {
        // x.className = x.className.replace(" w3-show", "");
        $('#' + acc_id).removeClass("w3-show").addClass("w3-hide");
        x.previousElementSibling.className =
        x.previousElementSibling.className.replace(" w3-blue", "");
        $('#' + icon_id).removeClass("fa-caret-down").addClass("fa-caret-right");
    }
}

// https://stackoverflow.com/questions/5684303/javascript-window-open-pass-values-using-post
// function to send POST form and open it in new window

//function openWindowWithPost(url, data) {
//    var form = document.createElement("form");
//    form.target = "_blank";
//    form.method = "POST";
//    form.action = url;
//    form.style.display = "none";
//
//    for (var key in data) {
//        var input = document.createElement("input");
//        input.type = "hidden";
//        input.name = key;
//        input.value = data[key];
//        form.appendChild(input);
//    }
//
//    document.body.appendChild(form);
//    form.submit();
//    document.body.removeChild(form);
//}

// Lumo2 pdf export from plotly svg
async function safeCaptureGraph(graphId) {
  try {
    // Step 1: Wait for Plotly div to exist
    const plotDiv = document.getElementById(graphId);
    if (!plotDiv) {
      throw new Error('Plot div not found: ' + graphId);
    }
    
    // Step 2: Wait for SVG to be fully rendered
    await new Promise((resolve) => {
      const checkReady = () => {
        const svg = plotDiv.querySelector('.main-svg');
        if (svg && svg.getAttribute('width')) {
          resolve();
        } else if (Date.now() > timeout) {
          resolve();
        } else {
          setTimeout(checkReady, 50);
        }
      };
      
      const timeout = Date.now() + 5000;
      checkReady();
    });
    
    // Step 3: Find the main SVG (THIS IS THE KEY FIX)
    // Based on your debug: first SVG IS the main-svg element
    const svgElement = plotDiv.querySelector('.main-svg');
    
    if (!svgElement) {
      throw new Error('SVG element (.main-svg) not found');
    }
    
    // console.log('Found main-svg element:', svgElement);
    
    // Step 4: Serialize SVG to string
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgElement);
    // console.log('SVG serialized, length:', svgString.length);
    
    // Step 5: Convert SVG to Canvas
    const canvas = document.createElement('canvas');
    const width = parseInt(svgElement.getAttribute('width')) || 1537;
    const height = parseInt(svgElement.getAttribute('height')) || 450;
    
    canvas.width = width * 2;  // 2x scale for better resolution
    canvas.height = height * 2;
    
    const ctx = canvas.getContext('2d');
    const img = new Image();
    
    const svgBlob = new Blob([svgString], {type: 'image/svg+xml;charset=utf-8'});
    const url = URL.createObjectURL(svgBlob);
    // console.log('Created SVG blob URL');
    
    return new Promise((resolve) => {
      img.onload = function() {
        console.log('Image loaded successfully');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        
        // Fill white background (SVG transparent areas become black by default)
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        URL.revokeObjectURL(url);
        
        // console.log('✅ Captured PNG dataURL');
        // console.log('Data URL length:', dataUrl.length);
        // console.log('Data URL prefix:', dataUrl.substring(0, 50));
        resolve(dataUrl);
      };
      
      img.onerror = function(error) {
        // console.error('❌ Image load error:', error);
        URL.revokeObjectURL(url);
        resolve(null);
      };
      
      img.src = url;
    });
    
  } catch (error) {
    // console.error('Safe capture error:', error);
    // console.error('Stack:', error.stack);
    return null;
  }
}

// https://www.chartjs.org/docs/latest/general/responsive.html#important-note
function beforePrintHandler () {
  for (var id in Chart.instances) {
    Chart.instances[id].resize();
  }
}

$(document).ready(function() {
  $('#third_br').remove();
  if ($(window).width() < 600) {
      $('#page_menu').remove();
    $('#second_br').remove();
    // hide left menu items
    if ($('#somatic_acc').length) {
        myAccFunc('hg19_acc', 'hg19_icon');
    }
      myAccFunc('hg38_acc', 'hg38_icon');
    if ($('#somatic_acc').length) {
      myAccFunc('somatic_acc', 'somatic_icon');
    }
    if ($('#bonus_acc').length) {
      myAccFunc('bonus_acc', 'bonus_icon');
    }    
      $('#smart_menu').hide();
      $('#openNav').css('visibility', 'visible');
      $('#global_content').animate({marginLeft: '0%'});
      $('#warning_content').animate({marginLeft: '0%'});
      $('#mobile_var_name').show();
      $('#defgen_hg19').remove();
      $('#defgen_hg38').remove();
  }
  else if ($(window).width() < 900) {
    $('#second_br').remove();
    $('#smart_menu').find('a').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').find('button').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').find('span').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').children().removeClass('w3-xxlarge').addClass('w3-medium');
    $('#global_content').animate({marginLeft: '25%'});
      $('#warning_content').animate({marginLeft: '25%'});
      $('#smart_menu').width('25%');
  }
  else if($(window).width() < 1300) {
    $('#smart_menu').find('a').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').find('button').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').find('span').removeClass('w3-large').addClass('w3-medium');
    $('#smart_menu').children().removeClass('w3-xxlarge').addClass('w3-medium');
    if ($('#login_name').length) {$('#login_name').remove();}
  }
  // press enter in missense-visual form to trigger it
  $('#gnomad_filter_value').keydown(function (e) {
    //alert(e.which);
    if ((e.which && e.which == 13) || (e.keyCode && e.keyCode == 13)) {
      $('#missense_visual_submit_btn').click();
      return false;
    } else {
      return true;
    }
  });

  // transform all tables as datatables
  $('.w3-table').DataTable({
    responsive: true,
    dom: 't',
    "order": [],
  "pageLength": 35,
    //scrollY: 600,
    buttons: [
        'copy', 'excel', 'pdf'
    ]
  });
  // deal with dbscSNV/spliceai table which can be empty
  if (!$('#spliceai_ag_50_tr').length && !$('#spliceai2_summary_tr').length && !$('#no_spliceai2_tr').length && !$('#dbscsnvada').length && !$('#dbscsnvrf').length && !$('#absplice_max').length && !$('#no_absplice_max').length) {
    $('#splicing_table').hide();
    $('#splicing_table').DataTable().destroy();
  }

  // trick to force charts.js script execution and to get canvas in pdf export
  // charts are displayed by default and then quickly hidden
  $('#radar_splicing_modal').hide();
  $('#radar_missense_modal').hide();
  $('#radar_mobideep_modal').hide();

  function convert_dt(config, table_id, table_title, table_title_style, doc) {
    var dt = $('#' + table_id).DataTable();
    var data = dt.buttons.exportData(config.exportOptions);
    // var info = dt.buttons.exportInfo(config);
    var rows = [];
    if (config.header) {
      rows.push($.map(data.header, function(d) {
        return {
          text: typeof d === 'string' ? d : d + '',
          style: 'tableHeader'
        };
      }));
    }
    var overall_threshold = -7
    var noncoding_threshold = -7
    for (var i = 0, ien = data.body.length; i < ien; i++) {
      var row_feat = (data.body[i] && data.body[i][0]) ? String(data.body[i][0]) : '';
      var is_sai2_row = row_feat.indexOf('spliceAI2') !== -1;
      rows.push($.map(data.body[i], function(d) {
        var color_style = '#000000';
        if (table_title === 'Missense predictions'){
          if (d === 'Damaging' || d === 'Probably Damaging' || d === 'Likely Pathogenic') {color_style = '#FF0000'}
          else if (d === 'Possibly Damaging') {color_style = '#FF6020'}
          else if (d === 'Tolerated' || d === 'Neutral' || d === 'Benign' || d === 'Likely Benign') {color_style = '#00A020'}
        }
        else if (table_title === 'dbscSNV, SpliceAI and AbSplice' || table_title === 'SpliceAI2 predicted outcomes'){
          // we need to split str to get actual spliceAI values
          var split_str = d.split(" ");
          var re_sai2 = /^[+-]?\d(\.\d+)?$/;
          var re = /^\d\.\d{2}$/;
          var totest = Math.abs(parseFloat(split_str[0]));
          if (is_sai2_row && !isNaN(totest) && re_sai2.test(split_str[0])) {
            if (totest <= 0.1) {color_style = '#00A020'}
            else if (totest > 0.5) {color_style = '#FF0000'}
            else if (totest > 0.25) {color_style = '#FF6020'}
            else if (totest > 0.1) {color_style = '#FFA020'}
          }
          else if (!isNaN(totest) && re.test(split_str[0])) {
            if (totest < 0.2) {color_style = '#00A020'}
            else if (totest > 0.8) {color_style = '#FF0000'}
            else if (totest > 0.5) {color_style = '#FF6020'}
            else if (totest >= 0.2) {color_style = '#FFA020'}
          }
          else if (!isNaN(totest)) {
            if (totest < 0.01) {color_style = '#00A020'}
            else if (totest > 0.2) {color_style = '#FF0000'}
            else if (totest > 0.05) {color_style = '#FF6020'}
            else if (totest >= 0.01) {color_style = '#FFA020'}
          }
        }
        else if (table_title === 'Positions'){
          // we need to split str to get actual metadome values
          var split_str = d.split(/[:-]+/);
          if (split_str[1] === '               highly intolerant       ') {color_style = '#D7191C'}
          else if (split_str[1] === '               intolerant       ') {color_style = '#FF0000'}
          else if (split_str[1] === '               slightly intolerant       ') {color_style = '#00CCBC'}
          else if (split_str[1] === '               neutral       ') {color_style = '#F9D057'}
          else if (split_str[1] === '               slightly tolerant        ') {color_style = '#00CCBC'}
          else if (split_str[1] === '               tolerant       ') {color_style = '#2E64FE'}
          else if (split_str[1] === '               highly tolerant       ') {color_style = '#0404B4'}
        }
        else if (table_title === 'Population frequencies and databases') {
          var re = /Likely[\s_][Bb]enign/;
          if (re.test(d)) {color_style = '#0000A0'}
          re = /^Benign\s?\*{0,4}/;
          if (re.test(d)) {color_style = '#00A020'}
          // re = /^Benign\s?\*{0,4}$/;
          // if (re.test(d)) {color_style = '#00A020'}
          re = /Likely[\s_][Pp]athogenic/;
          if (re.test(d)) {color_style = '#FF6020'}
          // re = /^Pathogenic\s?\*{0,4}$/;
          // if (re.test(d)) {color_style = '#FF0000'}
          re = /^Pathogenic\s?\*{0,4}/;
          if (re.test(d)) {color_style = '#FF0000'}
        }
        else if (table_title === 'Overall predictions'){
          if (d === 'High missense' || d === 'Clinvar pathogenic' || d === 'High splice' || d === 'nonsense' || d === 'frameshift') {color_style = '#FF0000'}
          if (d === 'Moderate missense' || d === 'Moderate splice') {color_style = '#FF6020'}
          if (d === 'Low missense' || d === 'Low splice' || d ==='Splice indel') {color_style = '#FFA020'}
          if (d === 'PhyloP Primates score:') {overall_threshold = 0.304}
          else if (d === 'cactus 241 way phyloP:') {overall_threshold = 1.345}
          if (overall_threshold === -7 && d <= overall_threshold) {color_style = '#FF0000'}
          else if (overall_threshold !== -7) {
            if (d >= overall_threshold) {color_style = '#FF0000'}
          }
        }
        else if (table_title === 'Non coding variants predictions'){
          if (d === 'ReMM:') {noncoding_threshold = 0.961; noncoding_lp = 0.924;}
          else if (d === 'MobiDeep:') {noncoding_threshold = 0.9684; noncoding_lp = 0.6}
          else if (d === 'PromoterAI:') {noncoding_threshold = 0.5}
          if (noncoding_threshold === 0.961) { // ReMM
            if (d >= noncoding_lp && d < noncoding_threshold) {color_style = '#FF6020';}
            else if (d >= noncoding_threshold) {color_style = '#FF0000'}
          }
          else if (noncoding_threshold === 0.9684) { // MobiDeep
            if (/^[0-1]\.\d{4}/.test(d)) {
              let mobideep_raw = d.match(/^([0-1]\.\d{4})/);
              if (mobideep_raw[0] >= noncoding_lp && mobideep_raw[0] < noncoding_threshold) {color_style = '#FF6020';}
              else if (mobideep_raw[0] >= noncoding_threshold) {color_style = '#FF0000'}
            }
          }
          else if (Math.abs(d) >= noncoding_threshold) {color_style = '#FF0000'}
        }
        else if (table_title === 'Classification history' || table_title === 'Epigenetic signature') {
          var split_str = d.split(" ");
          if (split_str[1] === '5') {color_style = '#FF0000'}
          else if (split_str[1] === '4') {color_style = '#FF6020'}
          else if (split_str[1] === '3') {color_style = '#969696'}
          else if (split_str[1] === '2') {color_style = '#0000A0'}
          else if (split_str[1] === '1') {color_style = '#00A020'}
        }
        return {
          text: typeof d === 'string' ? d : d + '',
          style: i % 2 ? 'tableBodyEven'  : 'tableBodyOdd',
          color: color_style
        };
      }));
    }
    if (config.footer && data.footer) {
      rows.push($.map(data.footer, function(d) {
        return {
          text: typeof d === 'string' ? d : d + '',
          style: 'tableFooter'
        };
      }));
    }
    // return rows;
    doc['content'].push(
      " ",
      {text: table_title, style: table_title_style, tocItem: true},
      " ", {
        table: {
          headerRows: 1,
          body: rows
        },
        layout: 'noBorders'
      }
    );
    return doc;
  }
  function addZero(i) {
    if (i < 10) {
      i = "0" + i;
    }
    return i;
  }
  function formatDate() {
    var d = new Date();
    //var x = document.getElementById("demo");
    var h = addZero(d.getHours());
    var m = addZero(d.getMinutes());
    var s = addZero(d.getSeconds());
    var js_date = "MobiDetails accessed " + d.toLocaleDateString();
    var js_time = " - " + h + ":" + m + ":" + s;
    return js_date + js_time;// + "-" h + ":" + m + ":" + s;
  }

  

  // adapted from https://sharepoint.stackexchange.com/questions/234464/datatables-plugin-print-multiple-tables-on-one-page
  // uses pdfMake https://pdfmake.github.io/docs
  // http://pdfmake.org/#/gettingstarted
  // export multiple tables in one single pdf

  $('#ExportPdf').on("click", async function() {
    var config = {
        className: "buttons-pdf buttons-html5",
        customize: null,
        download: "download",
        exportOptions: {},
        extension: ".pdf",
        filename: "*",
        footer: false,
        header: true,
        messageBottom: "*",
        messagetop: "*",
        namespace: ".dt-button-2",
        orientation: "portrait",
        pageSize: "A4",
        title: "*",
    author:"MobiDetails",
    };

    var doc = {
      pageSize: config.pageSize,
      pageOrientation: config.orientation,
      footer: function(currentPage, pageCount) {
        return {
          margin:10,
          alignment: 'right',
          text: currentPage.toString() + ' of ' + pageCount
        }
      },
      header: function() {
        return {
          margin:10,
          alignment: 'right',
          text: formatDate()
        }
      },
      content: [
        " ",
        " ",
        {
          toc: {
            title: {text: "Table of Content", style: 'table_title'},
          }
        },
        " ",
        " ",
        {text: "Click on a page number to get to the corresponding page (i.e. page numbers are clickable ;) ).", pageBreak: "after"}
      ],
      styles: {
        tableHeader: {
          bold: true,
          fontSize: 11,
          color: 'white',
          fillColor: '#2d4154',
          alignment: 'center'
        },
        tableBodyEven: {},
        tableBodyOdd: {
            fillColor: '#f3f3f3'
        },
        damaging: {
          color: '#ff0000'
        },
        tableFooter: {
          bold: true,
          fontSize: 11,
          color: 'white',
          fillColor: '#2d4154'
        },
        title: {
          alignment: 'center',
          fontSize: 14
        },
        table_title: {
          fontSize: 12,
          bold: true,
        },
        table_subtitle: {
          fontSize: 12,
          italics: true,
        },
        message: {},
      },
      defaultStyle: {
        fontSize: 9
      }
    };
    if ($("#nomenclature_table").length) {
      var dt = $('#nomenclature_table').DataTable();
      var info = dt.buttons.exportInfo(config);
      doc = convert_dt(config, "nomenclature_table", "Nomenclatures", "table_title", doc);
    }
    if ($("#position_table").length) {
      doc = convert_dt(config, "position_table", "Positions", "table_title", doc);
    }
    if ($("#population_table").length) {
      doc = convert_dt(config, "population_table", "Population frequencies and databases", "table_title", doc);
    }
    if ($("#functional_table").length) {
      doc = convert_dt(config, "functional_table", "Functional studies", "table_title", doc);
    }
    if ($("#prediction_table").length) {
      doc = convert_dt(config, "prediction_table", "Overall predictions", "table_title", doc);
    }
    if ($("#prediction_table_").length) {
      doc = convert_dt(config, "prediction_table", "Positions", "table_title", doc);
    }
    if ($('#segment_drawing').length) {
      var segment_image = document.querySelector('#segment_drawing').toDataURL();
      doc['content'].push(
        " ",
        {text: "Splicing context and predictions", style: "table_title", tocItem: true},
        " ",
        {image: segment_image, width: 350, alignment: 'center'}
      );
    }
    if ($('#maxent5ss_table').length) {
      doc = convert_dt(config, "maxent5ss_table", "MaxEntScan 5'ss", "table_subtitle", doc);
    }
    if ($('#maxent3ss_table').length) {
      doc = convert_dt(config, "maxent3ss_table", "MaxEntScan 3'ss", "table_subtitle", doc);
    }
    if ($('#spip_summary').length) {
      doc = convert_dt(config, "spip_summary", "SPiP summary", "table_subtitle", doc);
    }
    if ($('#spip_full').length) {
      doc = convert_dt(config, "spip_full", "Full SPiP results", "table_subtitle", doc);
    }
    if ($('#splicing_radar').width() > 0) {
      // transform radars into pdf
      var splicing_radar_image = document.querySelector('#splicing_radar').toDataURL();
      doc['content'].push(
        " ",
        {text: "Splicing radar", style: "table_subtitle"},
        "Values are normalised (0-1), 0 being the less damaging and 1 the most for each predictor.",
        {image: splicing_radar_image, width: 350, alignment: 'center'}
      );
    }
    if ($.fn.DataTable.isDataTable('#splicing_table')) {
      doc = convert_dt(config, "splicing_table", "dbscSNV, SpliceAI and AbSplice", "table_subtitle", doc);
    }
    if ($.fn.DataTable.isDataTable('#spliceai2_outcomes_table')) {
      doc = convert_dt(config, "spliceai2_outcomes_table", "SpliceAI2 predicted outcomes", "table_subtitle", doc);
    }
    if ($('#absplice_bar').width() > 0) {
      // transform bar charts into pdf
      var absplice_bar_chart = document.querySelector('#absplice_bar').toDataURL();
      doc['content'].push(
        " ",
        {text: "AbSplice tissue prediction", style: "table_subtitle", tocItem: true},
        "The scores represent the probability that a given variant causes aberrant splicing in a given tissue. AbSplice thresholds are defined as 0.01 (low), 0.05 (intermediate), and 0.2 (high).",
        {image: absplice_bar_chart, width: 500, alignment: 'center'}
      );
    }
    if ($('#igv_div').length && igv.browser) {
      // var igv_svg = igv.browser.toSVG();
      doc['content'].push(
        " ",
        {text: "SpliceAI-visual IGV view", style: "table_subtitle", tocItem: true},
        " ",
        " ",
        {svg: igv.browser.toSVG(), width: 500, alignment: 'center'},
        " ",
      );
    }
    if ($('#missense_table').length) {
      doc['content'].push(
        " ",
        {text: "Missense predictions", style: "table_title"},
        " ",
      );
      if ($('#missense_radar').width() > 0) {
        // transform radars into pdf
        var missense_radar_image = document.querySelector('#missense_radar').toDataURL();
        doc['content'].push(
          " ",
          {text: "Missense radar", style: "table_subtitle", tocItem: true},
          "Values are normalised (0-1), 0 being the less damaging and 1 the most for each predictor.",
          {image: missense_radar_image, width: 350, alignment: 'center'}
        );
      }
      // transform missense_visual plotly into pdf
      if ($('#missense_visual_graph').width() > 0) {
        await safeCaptureGraph('missense_visual_graph').then(imageData => {
          if (imageData) {
            // console.log('SUCCESS! Image captured.');
            // console.log('Length:', imageData.length);
            // Add to PDF
            doc['content'].push(
              " ",
              { text: "Missense-visual", style: "table_subtitle", tocItem: true },
              "gnomAD and Clinvar P/LP variants plotted on the protein",
              { image: imageData, width: 500, alignment: 'center' }
            );
          }
        });
      }
      doc = convert_dt(config, "missense_table", "Missense predictions", "table_subtitle", doc);
    }
    if ($('#dbmts_table').length) {
      doc = convert_dt(config, "dbmts_table", "dbMTS results", "table_title", doc);
    }
    // if ($('#morfee_table').length) {
    //   doc = convert_dt(config, "morfee_table", "MORFEE results", "table_title", doc);
    // }
    if ($("#noncoding_table").length) {
      doc = convert_dt(config, "noncoding_table", "Non coding variants predictions", "table_title", doc);
      if ($('#mobideep_radar').width() > 0) {
      // transform radars into pdf
      var mobideep_radar_image = document.querySelector('#mobideep_radar').toDataURL();
      doc['content'].push(
        " ",
        {text: "MobiDeep radar", style: "table_subtitle"},
        "Thresholds are presented per variant location together with the MobiDeep raw score (large blue dot). If the Mobideep score is below the threshold (i.e. in the white area), the variant is predicted as benign. Ns presented for each locations correspond to the number of pathogenic variants (previously hidden to the model) which, with 10Ns benign variants of each location, were used to build the thresholds.",
        {image: mobideep_radar_image, width: 350, alignment: 'center'}
      );
      }
    }
    if ($('#remm_linechart').width() > 0) {
      // transform radars into pdf
      var remm_linechart_image = document.querySelector('#remm_linechart').toDataURL();
      doc['content'].push(
        " ",
        {text: "ReMM scores for deleted positions", style: "table_subtitle", tocItem: true},
        "Below are presented the ReMM score(s) for the positions affected by the deletion. The idea being that if one or several nucleotides with high scores are removed, the deletion is likely to have an impact.",
        {image: remm_linechart_image, width: 350, alignment: 'center'}
      );
    }
    // if ($('#episignature_table').length) {
    //   doc = convert_dt(config, "episignature_table", "Epigenetic signature", "table_title", doc);
    // }
    if ($('#class_table').length) {
      doc = convert_dt(config, "class_table", "Classification history", "table_title", doc);
    }
    // pubmed
    if ($('#list_from_litvar2').length && Array.from(document.getElementById('list_from_litvar2').getElementsByTagName('li')).map(item => item.textContent).length > 0) {
      const articles = $('#hidden_pubmed_results').text().split(';');
      doc['content'].push(
        " ",
        {text: "Pubmed citations", style: "table_title", tocItem: true},
        " ",
        { text: 'Click Me to view details on LitVar2 !', link:  $('#hidden_litvarlink').text() },
        " ",
        { text: $('#intro_litvar').text() },
        {
          ul: Array.from(document.getElementById('list_from_litvar2').getElementsByTagName('li')).map(item => item.textContent),
          pageBreak: 'after'
        }
      );
    }
    else {
      doc['content'].push(
        " ",
        {text: "Pubmed citations", style: "table_title"},
        " ",
        {text: "No Pubmed citations found using LitVar"}
      );
    }
    if ($('#admin_table').length) {
      doc = convert_dt(config, "admin_table", "Administrative data", "table_title", doc);
    }
    if ($('#resource_table').length) {
      doc = convert_dt(config, "resource_table", "Tools and versions", "table_title", doc);
    }


    //get formatted date to report access time
    // info.messageTop = formatDate();
    // optional places for additional data
    if (info.messageTop) {
        doc.content.unshift({
            text: info.messageTop,
            style: 'message',
            margin: [0, 0, 0, 12]
        });
    }
    if (info.messageBottom) {
        doc.content.push({
            text: info.messageBottom,
            style: 'message',
            margin: [0, 0, 0, 12]
        });
    }
    if (info.title) {
        doc.content.unshift({
            text: info.title,
            style: 'title',
            margin: [0, 0, 0, 12]
        });
    }
    if (config.customize) {
        config.customize(doc, config);
    }
    console.log(doc.content )
    // pdfmake comes with datatables
    pdfMake.createPdf(doc).download($('#hgvs_nm_nom').text() + '.pdf');
  });

  if (typeof sai2_visual_data !== 'undefined' && sai2_visual_data && document.getElementById('sai2_svg')) {
    init_spliceai2_visual(sai2_visual_data);
  }
});

/* ==========================================================================
   SpliceAI2-visual Sashimi SVG Renderer (Zero external dependencies)
   ========================================================================== */
var sai2_state = null;
var SAI2_DEFAULT_READOUT = 'Hover an arc or splice site for exact GRCh38 coordinates and \u0394 scores. Drag horizontally or use \u2212 / + to zoom.';

function toggle_spliceai2_detailed() {
  var el = $('#spliceai2_detailed');
  el.toggle();
  // Recalculate DataTables Responsive column widths when revealed from display:none
  if (el.is(':visible') && $.fn.DataTable.isDataTable('#spliceai2_full_table')) {
    $('#spliceai2_full_table').DataTable().columns.adjust().responsive.recalc();
  }
}

function sai2_esc_html(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function update_sai2_default_readout() {
  var readout = document.getElementById('sai2_readout_left');
  if (!readout || !sai2_state) return;
  if (sai2_state.filterOid === 'all') {
    readout.textContent = SAI2_DEFAULT_READOUT;
    return;
  }
  var outs = sai2_state.data.outcomes || [];
  for (var i = 0; i < outs.length; i++) {
    if (outs[i].id === sai2_state.filterOid) {
      var o = outs[i];
      readout.textContent = o.feat + ' ' + o.desc + (o.jSub ? (' ' + o.jSub) : '');
      return;
    }
  }
  readout.textContent = SAI2_DEFAULT_READOUT;
}

function init_spliceai2_visual(data) {
  sai2_state = {
    data: data,
    filterOid: 'all',
    hoverOid: null,
    viewMin: data.autoRegion[0],
    viewMax: data.autoRegion[1],
    dragging: false,
    dragStartX: 0,
    dragStartRange: null
  };

  var sel = document.getElementById('sai2_outcome_select');
  if (sel) {
    while (sel.firstChild) sel.removeChild(sel.firstChild);
    var optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = 'Display: All predicted events (' + data.outcomes.length + ')';
    sel.appendChild(optAll);
    for (var i = 0; i < data.outcomes.length; i++) {
      var o = data.outcomes[i];
      var opt = document.createElement('option');
      opt.value = o.id;
      var suffix = (o.jDelta && o.jDelta !== '-') ? (' (' + o.jDelta + ')') : '';
      opt.textContent = o.feat.replace(/:$/, '') + suffix;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', function(ev) {
      sai2_state.filterOid = ev.target.value;
      apply_sai2_outcome_opacity();
      update_sai2_default_readout();
    });
  }

  var scaleSel = document.getElementById('sai2_scale_select');
  if (scaleSel) {
    scaleSel.addEventListener('change', render_spliceai2_sashimi);
  }

  var svg = document.getElementById('sai2_svg');
  if (svg) {
    svg.addEventListener('wheel', function(ev) {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      zoom_spliceai2_plot(ev.deltaY > 0 ? 1.25 : 0.8);
    }, { passive: false });

    svg.addEventListener('mousedown', function(ev) {
      ev.preventDefault();
      sai2_state.dragging = true;
      sai2_state.dragStartX = ev.clientX;
      sai2_state.dragStartRange = [sai2_state.viewMin, sai2_state.viewMax];
      svg.style.cursor = 'grabbing';
    });
    window.addEventListener('mousemove', function(ev) {
      if (!sai2_state || !sai2_state.dragging) return;
      var rect = svg.getBoundingClientRect();
      var dxFrac = (ev.clientX - sai2_state.dragStartX) / Math.max(200, rect.width);
      var span = sai2_state.dragStartRange[1] - sai2_state.dragStartRange[0];
      var compressed = document.getElementById('sai2_scale_select').value === 'compressed';
      var sign = (compressed && sai2_state.data.strand === '-') ? 1 : -1;
      var shift = Math.round(sign * dxFrac * span);
      sai2_state.viewMin = sai2_state.dragStartRange[0] + shift;
      sai2_state.viewMax = sai2_state.dragStartRange[1] + shift;
      render_spliceai2_sashimi();
    });
    window.addEventListener('mouseup', function() {
      if (sai2_state && sai2_state.dragging) {
        sai2_state.dragging = false;
        svg.style.cursor = 'grab';
      }
    });
  }

  render_spliceai2_sashimi();
}

function zoom_spliceai2_plot(factor) {
  if (!sai2_state) return;
  var C = sai2_state.data;
  var curSpan = Math.max(1, sai2_state.viewMax - sai2_state.viewMin);
  var maxSpan = Math.max(C.fullRegion[1] - C.fullRegion[0], 65536);
  var newSpan = Math.max(600, Math.min(maxSpan, curSpan * factor));
  if (C.pos >= sai2_state.viewMin && C.pos <= sai2_state.viewMax) {
    var frac = (C.pos - sai2_state.viewMin) / curSpan;
    sai2_state.viewMin = Math.round(C.pos - frac * newSpan);
    sai2_state.viewMax = Math.round(sai2_state.viewMin + newSpan);
  } else {
    var mid = (sai2_state.viewMin + sai2_state.viewMax) / 2;
    sai2_state.viewMin = Math.round(mid - newSpan / 2);
    sai2_state.viewMax = Math.round(mid + newSpan / 2);
  }
  render_spliceai2_sashimi();
}

function reset_spliceai2_zoom() {
  if (!sai2_state) return;
  sai2_state.viewMin = sai2_state.data.autoRegion[0];
  sai2_state.viewMax = sai2_state.data.autoRegion[1];
  render_spliceai2_sashimi();
}

function full_spliceai2_zoom() {
  if (!sai2_state) return;
  sai2_state.viewMin = sai2_state.data.fullRegion[0];
  sai2_state.viewMax = sai2_state.data.fullRegion[1];
  render_spliceai2_sashimi();
}

// Piecewise genomic-to-pixel scale: compresses long introns logarithmically and flips '-' strand to 5' -> 3'
function build_spliceai2_scale(C, gMin, gMax, x0, x1, compressed) {
  var visExons = C.exons.filter(function(e) { return e.end >= gMin && e.start <= gMax; });
  var fwd, segs = [];
  if (!compressed) {
    fwd = function(g) { return x0 + ((g - gMin) / Math.max(1, gMax - gMin)) * (x1 - x0); };
  } else {
    var ivs = [];
    for (var i = 0; i < visExons.length; i++) {
      var e = visExons[i];
      var s = Math.max(gMin, e.start - 55);
      var en = Math.min(gMax, e.end + 55);
      if (e.exts && e.exts.length) {
        for (var ei = 0; ei < e.exts.length; ei++) {
          s = Math.min(s, Math.max(gMin, e.exts[ei].start - 25));
          en = Math.max(en, Math.min(gMax, e.exts[ei].end + 25));
        }
      }
      ivs.push([s, en]);
    }
    if (C.pos >= gMin && C.pos <= gMax) {
      ivs.push([Math.max(gMin, C.pos - 40), Math.min(gMax, C.pos + 40)]);
    }
    ivs.sort(function(a, b) { return a[0] - b[0]; });
    var merged = [];
    for (var m = 0; m < ivs.length; m++) {
      if (!merged.length || ivs[m][0] > merged[merged.length - 1][1]) merged.push([ivs[m][0], ivs[m][1]]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], ivs[m][1]);
    }
    var cur = gMin;
    for (var k = 0; k < merged.length; k++) {
      if (merged[k][0] > cur) segs.push({ s: cur, e: merged[k][0], comp: true });
      segs.push({ s: merged[k][0], e: merged[k][1], comp: false });
      cur = merged[k][1];
    }
    if (cur < gMax) segs.push({ s: cur, e: gMax, comp: true });
    var intrW = visExons.length > 6 ? 120 : 210;
    var tot = 0;
    for (var j = 0; j < segs.length; j++) {
      segs[j].bp = Math.max(1, segs[j].e - segs[j].s);
      segs[j].w = segs[j].comp ? Math.min(segs[j].bp, intrW + 40 * Math.log10(Math.max(10, segs[j].bp))) : segs[j].bp;
      tot += segs[j].w;
    }
    var acc = x0;
    for (var p = 0; p < segs.length; p++) {
      segs[p].x0 = acc;
      segs[p].x1 = acc + (segs[p].w / Math.max(1, tot)) * (x1 - x0);
      acc = segs[p].x1;
    }
    fwd = function(g) {
      if (g <= gMin) return x0;
      if (g >= gMax) return x1;
      for (var q = 0; q < segs.length; q++) {
        if (g >= segs[q].s && g <= segs[q].e) {
          return segs[q].x0 + ((g - segs[q].s) / segs[q].bp) * (segs[q].x1 - segs[q].x0);
        }
      }
      return x1;
    };
  }
  var flip = compressed && C.strand === '-';
  var fn = function(g) { return flip ? (x0 + x1 - fwd(g)) : fwd(g); };
  fn.flipped = flip;
  fn.segs = segs;
  fn.visExons = visExons;
  return fn;
}

function sai2_bezier_pt(x1, y1, cx1, cy1, cx2, cy2, x2, y2, t) {
  var u = 1 - t;
  return {
    x: u*u*u*x1 + 3*u*u*t*cx1 + 3*u*t*t*cx2 + t*t*t*x2,
    y: u*u*u*y1 + 3*u*u*t*cy1 + 3*u*t*t*cy2 + t*t*t*y2
  };
}

function sai2_boxes_overlap(a, b) {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

// Greedy interval layering so overlapping arcs stack cleanly in 3 visual tiers (unmeasured arcs stay at tier 0)
function assign_sai2_tiers(jxns) {
  var sorted = jxns.slice().sort(function(a, b) {
    var ua = a.unmeasured ? 0 : 1, ub = b.unmeasured ? 0 : 1;
    if (ua !== ub) return ua - ub;
    return Math.abs(a.d - a.a) - Math.abs(b.d - b.a);
  });
  var intervals = [];
  for (var i = 0; i < sorted.length; i++) {
    var j = sorted[i];
    if (j.unmeasured) {
      j._tier = 0;
      continue;
    }
    var lo = Math.min(j.d, j.a), hi = Math.max(j.d, j.a), lvl = 0;
    for (var p = 0; p < intervals.length; p++) {
      if (!(hi <= intervals[p].lo + 5 || lo >= intervals[p].hi - 5)) {
        lvl = Math.max(lvl, intervals[p].lvl + 1);
      }
    }
    j._tier = Math.min(2, lvl);
    intervals.push({ lo: lo, hi: hi, lvl: j._tier });
  }
  return sorted;
}

function render_spliceai2_sashimi() {
  if (!sai2_state) return;
  var C = sai2_state.data;
  var gMin = sai2_state.viewMin, gMax = sai2_state.viewMax;
  var spanKb = ((gMax - gMin) / 1000).toFixed(1);
  var coordTxt = C.chrom + ':' + Math.round(gMin).toLocaleString() + '\u2013' + Math.round(gMax).toLocaleString();
  var visNums = C.exons.filter(function(e) { return !e.pseudo && e.end >= gMin && e.start <= gMax; }).map(function(e) { return e.num; });
  var winInfo = document.getElementById('sai2_window_info');
  if (winInfo) {
    winInfo.textContent = visNums.length
      ? ('Exons ' + Math.min.apply(null, visNums) + '\u2013' + Math.max.apply(null, visNums) + ' (' + coordTxt + ', ' + spanKb + ' kb)')
      : (coordTxt + ' (' + spanKb + ' kb)');
  }

  var compressed = document.getElementById('sai2_scale_select').value === 'compressed';
  var svg = document.getElementById('sai2_svg');
  var x0 = 64, x1 = 956;
  var xOf = build_spliceai2_scale(C, gMin, gMax, x0, x1, compressed);
  var out = [];

  if (C.pos >= gMin && C.pos <= gMax) {
    var vx = xOf(C.pos);
    out.push('<line x1="' + vx.toFixed(1) + '" y1="22" x2="' + vx.toFixed(1) + '" y2="306" stroke="#c53030" stroke-width="1" stroke-dasharray="3,3" stroke-opacity="0.65"/>');
    var lx = Math.max(x0 + 55, Math.min(x1 - 135, vx));
    out.push('<text x="' + lx.toFixed(1) + '" y="15" text-anchor="middle" font-family="Arial,sans-serif" font-size="11.5" font-weight="700" fill="#c53030">' + sai2_esc_html(C.cName) + '</text>');
  }

  var orientTxt = xOf.flipped ? "5' \u2192 3' (\u2212 strand reversed)" : ('GRCh38 (' + C.strand + ' strand)');
  out.push('<text x="' + x1 + '" y="15" text-anchor="end" font-family="Arial,sans-serif" font-size="11" fill="#666666">' + sai2_esc_html(orientTxt) + '</text>');

  var EXON_H = 22;

  function draw_track(yBase, laneH, isAlt) {
    var yTop = yBase - laneH;
    var baseCol = isAlt ? '#2b6cb0' : '#718096';
    var trackTitle = isAlt ? 'Mutant (ALT) \u2014 2D Junction usage' : 'Wild-Type (REF) \u2014 2D Junction usage';
    // Structural baseline only (no 0.0-1.0 Y-axis on exon lanes; exons are fixed-height RefSeq references)
    out.push('<line x1="' + x0 + '" y1="' + yTop + '" x2="' + x0 + '" y2="' + yBase + '" stroke="#cccccc" stroke-width="1" shape-rendering="crispEdges"/>');
    out.push('<line x1="' + x0 + '" y1="' + yBase + '" x2="' + x1 + '" y2="' + yBase + '" stroke="#bbbbbb" stroke-width="1" shape-rendering="crispEdges"/>');
    out.push('<text x="' + (x0 + 8) + '" y="' + (yTop + 11) + '" font-family="Arial,sans-serif" font-size="11.5" font-weight="700" fill="' + baseCol + '">' + trackTitle + '</text>');

    var exonBoxes = [], extBoxes = [];
    xOf.visExons.forEach(function(ex) {
      var raw1 = xOf(ex.start), raw2 = xOf(ex.end);
      var pxL = Math.max(x0, Math.min(raw1, raw2));
      var pxR = Math.max(pxL + 4, Math.min(x1, Math.max(raw1, raw2)));
      var yRectTop = yBase - EXON_H;

      if (ex.pseudo) {
        if (!isAlt && (ex.wt || 0) < 0.05) return;
        var pCol = isAlt ? (ex.col || '#c53030') : '#718096';
        var pTip = sai2_esc_html('Cryptic exon: ' + C.chrom + ':' + ex.start.toLocaleString() + '\u2013' + ex.end.toLocaleString() + ' (+' + (ex.end - ex.start + 1) + ' bp)');
        var pOid = sai2_esc_html(ex.oid || '');
        out.push('<g class="sai2-arc-grp sai2-interactive" data-oids="' + pOid + '" data-tip="' + pTip + '">');
        out.push('<rect x="' + pxL.toFixed(2) + '" y="' + yRectTop.toFixed(2) + '" width="' + (pxR - pxL).toFixed(2) + '" height="' + EXON_H + '" fill="' + pCol + '" fill-opacity="' + (isAlt ? '0.28' : '0.15') + '" stroke="' + pCol + '" stroke-width="1.4" stroke-dasharray="3,2"/>');
        out.push('</g>');
        exonBoxes.push({ gStart: ex.start, gEnd: ex.end, pxL: pxL, pxR: pxR, yTop: yRectTop });
        return;
      }

      // Fixed-height RefSeq exon block; qualitative skip cue activates only when a skipping outcome is selected/hovered
      var skipAttr = (isAlt && ex.skippedBy && ex.skippedBy.length) ? (' data-skipped-by="' + sai2_esc_html(ex.skippedBy.join(',')) + '"') : '';
      out.push('<rect class="sai2-canon-exon" x="' + pxL.toFixed(2) + '" y="' + yRectTop.toFixed(2) + '" width="' + (pxR - pxL).toFixed(2) + '" height="' + EXON_H + '" fill="' + baseCol + '" fill-opacity="0.80" stroke="' + baseCol + '" stroke-opacity="0" stroke-width="1.2"' + skipAttr + '/>');
      exonBoxes.push({ gStart: ex.start, gEnd: ex.end, pxL: pxL, pxR: pxR, yTop: yRectTop });

      if (isAlt && ex.exts && ex.exts.length) {
        ex.exts.forEach(function(ext) {
          if (ext.end < gMin || ext.start > gMax) return;
          var gExtStart = (ext.start === ex.end + 1) ? ex.end : ext.start;
          var gExtEnd = (ext.end === ex.start - 1) ? ex.start : ext.end;
          var er1 = xOf(gExtStart), er2 = xOf(gExtEnd);
          var eL = Math.max(x0, Math.min(er1, er2));
          var eR = Math.max(eL + 3, Math.min(x1, Math.max(er1, er2)));
          var eCol = ext.col || '#0f766e';
          var eTip = sai2_esc_html('Exon ' + ex.num + ' extension (+' + ext.bp + ' bp): ' + C.chrom + ':' + ext.start.toLocaleString() + '\u2013' + ext.end.toLocaleString() + ' (MT ' + ext.score.toFixed(2) + ')');
          out.push('<g class="sai2-arc-grp sai2-interactive" data-oids="' + sai2_esc_html(ext.oid || '') + '" data-tip="' + eTip + '">');
          out.push('<rect x="' + eL.toFixed(2) + '" y="' + yRectTop.toFixed(2) + '" width="' + (eR - eL).toFixed(2) + '" height="' + EXON_H + '" fill="' + eCol + '" fill-opacity="0.28" stroke="' + eCol + '" stroke-width="1.3" stroke-dasharray="3,2"/>');
          out.push('</g>');
          extBoxes.push({ gStart: ext.start, gEnd: ext.end, pxL: eL, pxR: eR, yTop: yRectTop });
        });
      }

      // Qualitative truncation ghost overlay (hidden in 'all' view; visible only when that truncation outcome is active)
      if (isAlt && ex.truncs && ex.truncs.length) {
        ex.truncs.forEach(function(tr) {
          if (tr.end < gMin || tr.start > gMax) return;
          var tr1 = xOf(tr.start), tr2 = xOf(tr.end);
          var tL = Math.max(pxL, Math.min(tr1, tr2));
          var tR = Math.min(pxR, Math.max(tr1, tr2));
          if (tR - tL < 2) return;
          var tTip = sai2_esc_html('Exon ' + ex.num + ' truncation (' + tr.bp + ' bp): ' + C.chrom + ':' + tr.start.toLocaleString() + '\u2013' + tr.end.toLocaleString());
          out.push('<g class="sai2-only-active sai2-interactive" style="display:none;" data-oids="' + sai2_esc_html(tr.oid || '') + '" data-tip="' + tTip + '">');
          out.push('<rect x="' + tL.toFixed(2) + '" y="' + yRectTop.toFixed(2) + '" width="' + (tR - tL).toFixed(2) + '" height="' + EXON_H + '" fill="#ffffff" fill-opacity="0.72" stroke="#0f766e" stroke-width="1.1" stroke-dasharray="3,2"/>');
          out.push('</g>');
        });
      }
    });

    // Snap splice junction endpoints flush to the upper corners of exon/extension rectangles
    function resolve_corner_anchor(gPos, swNum) {
      var rawX = xOf(gPos);
      function snap_box(b) {
        var w = Math.max(1, b.pxR - b.pxL);
        var inset = Math.min(swNum * 0.5, w * 0.5);
        var useRight = Math.abs(rawX - b.pxR) <= Math.abs(rawX - b.pxL);
        return { x: useRight ? (b.pxR - inset) : (b.pxL + inset), y: b.yTop };
      }
      for (var i = 0; i < exonBoxes.length; i++) {
        if (Math.abs(gPos - exonBoxes[i].gStart) <= 2 || Math.abs(gPos - exonBoxes[i].gEnd) <= 2) return snap_box(exonBoxes[i]);
      }
      for (var j = 0; j < extBoxes.length; j++) {
        if (Math.abs(gPos - extBoxes[j].gStart) <= 2 || Math.abs(gPos - extBoxes[j].gEnd) <= 2) return snap_box(extBoxes[j]);
      }
      for (var k = 0; k < exonBoxes.length; k++) {
        if (gPos > exonBoxes[k].gStart && gPos < exonBoxes[k].gEnd) return { x: Math.max(x0, Math.min(x1, rawX)), y: exonBoxes[k].yTop };
      }
      return { x: Math.max(x0, Math.min(x1, rawX)), y: yBase };
    }

    var rawJxns = (isAlt ? C.altJxns : C.refJxns).filter(function(j) {
      var lo = Math.min(j.d, j.a), hi = Math.max(j.d, j.a);
      var isChanged = isAlt && !j.unmeasured && Math.abs(j.delta || 0) > 0.01;
      return isChanged ? (hi >= gMin && lo <= gMax) : (lo >= gMin && hi <= gMax);
    });
    var jxns = assign_sai2_tiers(rawJxns);
    var placedBoxes = [], labelQueue = [];

    jxns.forEach(function(j) {
      var isUnm = Boolean(j.unmeasured);
      var isGhost = Boolean(j.lostGhost);
      var scoreVal = isUnm ? 0.10 : (j.score || 0);
      var swNum = isUnm ? 1.2 : (isGhost ? 1.5 : (1.3 + 2.6 * Math.pow(Math.max(0.05, scoreVal), 2.1)));
      var sw = swNum.toFixed(2);
      var aD = resolve_corner_anchor(j.d, swNum);
      var aA = resolve_corner_anchor(j.a, swNum);
      var pLeft = aD.x <= aA.x ? aD : aA;
      var pRight = aD.x <= aA.x ? aA : aD;
      var px1 = pLeft.x, y1 = pLeft.y, px2 = pRight.x, y2 = pRight.y;
      if (px2 - px1 < 4) return;

      // Cubic Bezier control y solved so midpoint B(0.5) hits apexY exactly: cy = (apexY - 0.125*(y1+y2)) / 0.75
      var tier = j._tier || 0;
      var tierHeights = [laneH * 0.56, laneH * 0.75, laneH * 0.93];
      var apexY = isUnm
        ? Math.min(Math.min(y1, y2) - 12, yBase - laneH * 0.44)
        : Math.min(Math.min(y1, y2) - (13 + tier * 15), yBase - tierHeights[tier]);
      var cy = (apexY - 0.125 * (y1 + y2)) / 0.75;
      var col = isUnm ? '#94a3b8' : (isAlt ? (j.col || baseCol) : baseCol);
      var dStr;
      if (isUnm) {
        dStr = ' \u2014 Not in Top-3 \u0394 (unscored in TSV)';
      } else if (isAlt && j.delta !== undefined) {
        dStr = ' (\u0394 ' + (j.delta >= 0 ? '+' : '') + j.delta.toFixed(2) + ', WT ' + j.ref.toFixed(2) + ' \u2192 MT ' + scoreVal.toFixed(2) + ')';
      } else {
        dStr = ' (WT ' + scoreVal.toFixed(2) + ')';
      }
      var tip = sai2_esc_html(j.desc + ': ' + C.chrom + ':' + j.d.toLocaleString() + ' \u2192 ' + j.a.toLocaleString() + dStr);
      var oidAttr = sai2_esc_html(j.oid || '');
      var pathD = 'M ' + px1.toFixed(2) + ',' + y1.toFixed(2) + ' C ' + px1.toFixed(2) + ',' + cy.toFixed(2) + ' ' + px2.toFixed(2) + ',' + cy.toFixed(2) + ' ' + px2.toFixed(2) + ',' + y2.toFixed(2);
      var grpCls = isGhost ? 'sai2-only-active sai2-interactive' : 'sai2-arc-grp sai2-interactive';
      var dashAttr = (isUnm || isGhost) ? ' stroke-dasharray="4,3"' : '';
      var opAttr = isUnm ? ' stroke-opacity="0.55"' : '';
      var styleAttr = isGhost ? ' style="display:none;"' : '';

      out.push('<g class="' + grpCls + '"' + styleAttr + ' data-oids="' + oidAttr + '" data-tip="' + tip + '">');
      out.push('<path d="' + pathD + '" fill="none" stroke="transparent" stroke-width="10"/>');
      out.push('<path d="' + pathD + '" fill="none" stroke="' + col + '" stroke-width="' + sw + '"' + dashAttr + opAttr + '/>');
      out.push('</g>');

      // Never print numeric score badges on unmeasured RefSeq context arcs
      if (isUnm) return;
      var isChanged = isAlt && Math.abs(j.delta || 0) > 0.01;
      if (!isChanged && !isGhost && (px2 - px1) < 44) return;

      var cands = [j.tPref || 0.50, 0.50, 0.35, 0.65, 0.26, 0.74];
      var chosen = null;
      for (var c = 0; c < cands.length; c++) {
        var pt = sai2_bezier_pt(px1, y1, px1, cy, px2, cy, px2, y2, cands[c]);
        var box = { x1: pt.x - 16, y1: pt.y - 8, x2: pt.x + 16, y2: pt.y + 8, cx: pt.x, cy: pt.y };
        if (!placedBoxes.some(function(b) { return sai2_boxes_overlap(box, b); })) {
          chosen = box;
          break;
        }
      }
      if (chosen) {
        if (!isGhost) placedBoxes.push(chosen);
        labelQueue.push({ box: chosen, col: col, txt: scoreVal.toFixed(2), oid: oidAttr, tip: tip, ghost: isGhost });
      }
    });

    labelQueue.forEach(function(item) {
      var b = item.box;
      var cls = item.ghost ? 'sai2-only-active sai2-interactive' : 'sai2-arc-grp sai2-interactive';
      var st = item.ghost ? ' style="display:none;"' : '';
      out.push('<g class="' + cls + '"' + st + ' data-oids="' + item.oid + '" data-tip="' + item.tip + '">');
      out.push('<rect x="' + (b.cx - 15).toFixed(1) + '" y="' + (b.cy - 7.5).toFixed(1) + '" width="30" height="15" rx="2" fill="#ffffff" fill-opacity="0.96"/>');
      out.push('<text x="' + b.cx.toFixed(1) + '" y="' + (b.cy + 3.5).toFixed(1) + '" text-anchor="middle" font-family="Arial,sans-serif" font-size="10.5" font-weight="700" fill="' + item.col + '">' + item.txt + '</text>');
      out.push('</g>');
    });
  }

  draw_track(116, 88, true);
  draw_track(216, 84, false);

  // 1D Sites (ALT) track: strict 0.0-1.0 Y-axis for real TSV 1D scores only
  var sBase = 278, sH = 42;
  out.push('<line x1="' + x0 + '" y1="' + (sBase - sH) + '" x2="' + x0 + '" y2="' + sBase + '" stroke="#333333" stroke-width="1" shape-rendering="crispEdges"/>');
  out.push('<line x1="' + x0 + '" y1="' + sBase + '" x2="' + x1 + '" y2="' + sBase + '" stroke="#bbbbbb" stroke-width="1" shape-rendering="crispEdges"/>');
  [0.0, 0.5, 1.0].forEach(function(v) {
    var ty = sBase - v * sH;
    out.push('<line x1="' + (x0 - 4) + '" y1="' + ty.toFixed(1) + '" x2="' + x0 + '" y2="' + ty.toFixed(1) + '" stroke="#333333" stroke-width="1"/>');
    out.push('<text x="' + (x0 - 7) + '" y="' + (ty + 3.5).toFixed(1) + '" text-anchor="end" font-family="Arial,sans-serif" font-size="10" fill="#444444">' + v.toFixed(1) + '</text>');
  });
  out.push('<text x="' + (x0 + 8) + '" y="' + (sBase - sH + 9) + '" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#333333">1D Sites (ALT)</text>');
  out.push('<line x1="' + (x1 - 196) + '" y1="' + (sBase - sH + 5) + '" x2="' + (x1 - 184) + '" y2="' + (sBase - sH + 5) + '" stroke="#15803d" stroke-width="2"/><text x="' + (x1 - 180) + '" y="' + (sBase - sH + 9) + '" font-family="Arial,sans-serif" font-size="10.5" fill="#333333">Donor</text>');
  out.push('<line x1="' + (x1 - 134) + '" y1="' + (sBase - sH + 5) + '" x2="' + (x1 - 122) + '" y2="' + (sBase - sH + 5) + '" stroke="#b91c1c" stroke-width="2"/><text x="' + (x1 - 118) + '" y="' + (sBase - sH + 9) + '" font-family="Arial,sans-serif" font-size="10.5" fill="#333333">Acceptor</text>');
  out.push('<line x1="' + (x1 - 56) + '" y1="' + (sBase - sH + 5) + '" x2="' + (x1 - 44) + '" y2="' + (sBase - sH + 5) + '" stroke="#555555" stroke-width="1.6" stroke-dasharray="2.5,2"/><text x="' + (x1 - 40) + '" y="' + (sBase - sH + 9) + '" font-family="Arial,sans-serif" font-size="10.5" fill="#555555">WT</text>');

  C.sites1D.filter(function(s) { return s.pos >= gMin && s.pos <= gMax; }).forEach(function(s) {
    var sx = xOf(s.pos);
    var oidsAttr = sai2_esc_html((s.oids || []).join(','));
    if (s.unmeasured) {
      // Unscored canonical RefSeq boundary: tiny neutral tick below 0.0 (never a fake score bar)
      var uName = s.type === 'don' ? "Canonical 5'ss" : "Canonical 3'ss";
      var uTip = sai2_esc_html(uName + ' (Exon ' + s.exon + ', ' + C.chrom + ':' + s.pos.toLocaleString() + ') \u2014 Not in Top-3 1D \u0394 (unscored in TSV)');
      out.push('<g class="sai2-arc-grp sai2-interactive" data-oids="' + oidsAttr + '" data-tip="' + uTip + '">');
      out.push('<rect x="' + (sx - 5).toFixed(1) + '" y="' + (sBase - 2) + '" width="10" height="10" fill="transparent"/>');
      out.push('<line x1="' + sx.toFixed(1) + '" y1="' + sBase + '" x2="' + sx.toFixed(1) + '" y2="' + (sBase + 4.5) + '" stroke="#94a3b8" stroke-width="1.6"/>');
      out.push('</g>');
      return;
    }

    var col = s.type === 'don' ? '#15803d' : '#b91c1c';
    var name = s.type === 'don' ? "Donor 5'ss" : "Acceptor 3'ss";
    var d = s.alt - s.ref;
    var tip = sai2_esc_html('1D ' + name + ' (' + C.chrom + ':' + s.pos.toLocaleString() + ') \u2014 WT ' + s.ref.toFixed(2) + ' \u2192 MT ' + s.alt.toFixed(2) + ' (\u0394 ' + (d >= 0 ? '+' : '') + d.toFixed(2) + ')');
    out.push('<g class="sai2-arc-grp sai2-interactive" data-oids="' + oidsAttr + '" data-tip="' + tip + '">');
    out.push('<rect x="' + (sx - 6).toFixed(1) + '" y="' + (sBase - sH) + '" width="12" height="' + (sH + 4) + '" fill="transparent"/>');
    if (Math.abs(d) >= 0.05) {
      var wx = s.alt >= 0.03 ? (sx - 2.5) : sx;
      var wy = sBase - s.ref * sH;
      out.push('<line x1="' + wx.toFixed(1) + '" y1="' + sBase + '" x2="' + wx.toFixed(1) + '" y2="' + wy.toFixed(1) + '" stroke="' + col + '" stroke-opacity="0.65" stroke-width="1.6" stroke-dasharray="2.5,2"/>');
      out.push('<line x1="' + (wx - 2.2).toFixed(1) + '" y1="' + wy.toFixed(1) + '" x2="' + (wx + 2.2).toFixed(1) + '" y2="' + wy.toFixed(1) + '" stroke="' + col + '" stroke-opacity="0.75" stroke-width="1.4"/>');
    }
    if (s.alt >= 0.03) {
      out.push('<line x1="' + sx.toFixed(1) + '" y1="' + sBase + '" x2="' + sx.toFixed(1) + '" y2="' + (sBase - s.alt * sH).toFixed(1) + '" stroke="' + col + '" stroke-width="2.2"/>');
    } else if (d <= -0.05) {
      // Hollow circle at 0.0 makes complete splice-site loss unmistakable
      out.push('<circle cx="' + sx.toFixed(1) + '" cy="' + (sBase - 2).toFixed(1) + '" r="2.6" fill="#ffffff" stroke="' + col + '" stroke-width="1.6"/>');
    }
    out.push('</g>');
  });

  // Bottom RefSeq gene model track
  var gY = 308;
  if (xOf.visExons.length) {
    var gxs = [];
    xOf.visExons.forEach(function(e) {
      gxs.push(Math.max(x0, Math.min(x1, xOf(e.start))), Math.max(x0, Math.min(x1, xOf(e.end))));
    });
    var gxMin = Math.min.apply(null, gxs), gxMax = Math.max.apply(null, gxs);
    out.push('<line x1="' + gxMin.toFixed(1) + '" y1="' + gY + '" x2="' + gxMax.toFixed(1) + '" y2="' + gY + '" stroke="#1e293b" stroke-width="1.4"/>');

    var breakLabels = [];
    if (compressed && xOf.segs && xOf.visExons.length <= 6) {
      xOf.segs.forEach(function(sg) {
        if (sg.comp && sg.bp > 900) {
          var mx = xOf((sg.s + sg.e) / 2);
          if (mx > gxMin + 34 && mx < gxMax - 34) breakLabels.push({ mx: mx, kb: (sg.bp / 1000).toFixed(1) });
        }
      });
    }
    var dir = (C.strand === '-' && !xOf.flipped) ? -1 : 1;
    for (var cx = gxMin + 26; cx < gxMax - 22; cx += 46) {
      var inEx = xOf.visExons.some(function(e) {
        var a = Math.min(xOf(e.start), xOf(e.end)), b = Math.max(xOf(e.start), xOf(e.end));
        return cx >= a - 6 && cx <= b + 6;
      });
      var nearBreak = breakLabels.some(function(bl) { return Math.abs(cx - bl.mx) < 38; });
      if (!inEx && !nearBreak) {
        out.push('<polyline points="' + (cx - 3.5 * dir).toFixed(1) + ',' + (gY - 3) + ' ' + cx.toFixed(1) + ',' + gY + ' ' + (cx - 3.5 * dir).toFixed(1) + ',' + (gY + 3) + '" fill="none" stroke="#475569" stroke-width="1.2"/>');
      }
    }
    breakLabels.forEach(function(bl) {
      out.push('<rect x="' + (bl.mx - 27).toFixed(1) + '" y="' + (gY - 7) + '" width="54" height="14" fill="#ffffff"/>');
      out.push('<text x="' + bl.mx.toFixed(1) + '" y="' + (gY + 3.5) + '" text-anchor="middle" font-family="Consolas,monospace" font-size="10" fill="#666666">// ' + bl.kb + 'kb</text>');
    });
    var compactEx = xOf.visExons.length > 6;
    xOf.visExons.forEach(function(ex) {
      var px1 = Math.max(x0, Math.min(xOf(ex.start), xOf(ex.end)));
      var px2 = Math.min(x1, Math.max(xOf(ex.start), xOf(ex.end)));
      var w = Math.max(6, px2 - px1);
      if (ex.pseudo) {
        var pCol = ex.col || '#c53030';
        out.push('<g class="sai2-arc-grp" data-oids="' + sai2_esc_html(ex.oid || '') + '">');
        out.push('<rect x="' + px1.toFixed(1) + '" y="' + (gY - 6) + '" width="' + w.toFixed(1) + '" height="12" fill="#fff5f5" stroke="' + pCol + '" stroke-width="1.4" stroke-dasharray="3,2"/>');
        out.push('<text x="' + ((px1 + px2) / 2).toFixed(1) + '" y="' + (gY + 21) + '" text-anchor="middle" font-family="Arial,sans-serif" font-size="10.5" font-weight="700" fill="' + pCol + '">Pseudo-exon</text>');
        out.push('</g>');
      } else {
        var eh = ex.cds ? 13 : 7;
        out.push('<rect x="' + px1.toFixed(1) + '" y="' + (gY - eh / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + eh + '" fill="#1e293b"/>');
        out.push('<text x="' + ((px1 + px2) / 2).toFixed(1) + '" y="' + (gY + 21) + '" text-anchor="middle" font-family="Arial,sans-serif" font-size="' + (compactEx ? 10 : 11) + '" fill="#222222">' + (compactEx ? ('Ex' + ex.num) : ('Exon ' + ex.num)) + '</text>');
      }
    });
  }

  svg.innerHTML = out.join('');
  apply_sai2_outcome_opacity();
  update_sai2_default_readout();

  var tipEl = document.getElementById('sai2_hover_tip');
  var readout = document.getElementById('sai2_readout_left');
  svg.querySelectorAll('.sai2-interactive').forEach(function(el) {
    el.addEventListener('mouseenter', function() {
      tipEl.textContent = el.dataset.tip;
      tipEl.style.display = 'block';
      if (readout) readout.textContent = el.dataset.tip;
      if (el.dataset.oids) {
        var oids = el.dataset.oids.split(',');
        if (sai2_state.filterOid === 'all' || oids.indexOf(sai2_state.filterOid) === -1) {
          if (oids[0]) { sai2_state.hoverOid = oids[0]; apply_sai2_outcome_opacity(); }
        }
      }
    });
    el.addEventListener('mousemove', function(ev) {
      var r = svg.parentElement.getBoundingClientRect();
      tipEl.style.left = Math.max(6, Math.min(r.width - 320, ev.clientX - r.left + 12)) + 'px';
      tipEl.style.top = Math.max(4, ev.clientY - r.top - 36) + 'px';
    });
    el.addEventListener('mouseleave', function() {
      tipEl.style.display = 'none';
      sai2_state.hoverOid = null;
      apply_sai2_outcome_opacity();
      update_sai2_default_readout();
    });
  });
}

function apply_sai2_outcome_opacity() {
  if (!sai2_state) return;
  var target = sai2_state.hoverOid || (sai2_state.filterOid !== 'all' ? sai2_state.filterOid : null);
  document.querySelectorAll('#sai2_svg .sai2-arc-grp').forEach(function(g) {
    if (!target) {
      g.style.opacity = '1';
    } else {
      var oids = g.dataset.oids ? g.dataset.oids.split(',') : [];
      g.style.opacity = (oids.indexOf(target) !== -1) ? '1' : '0.15';
    }
  });
  document.querySelectorAll('#sai2_svg .sai2-only-active').forEach(function(g) {
    var oids = g.dataset.oids ? g.dataset.oids.split(',') : [];
    g.style.display = (target && oids.indexOf(target) !== -1) ? 'inline' : 'none';
  });
  document.querySelectorAll('#sai2_svg .sai2-canon-exon[data-skipped-by]').forEach(function(r) {
    var oids = r.dataset.skippedBy.split(',');
    var isSkipped = Boolean(target && oids.indexOf(target) !== -1);
    r.setAttribute('fill-opacity', isSkipped ? '0.22' : '0.80');
    r.setAttribute('stroke-opacity', isSkipped ? '0.90' : '0');
    r.setAttribute('stroke-dasharray', isSkipped ? '3,2' : '');
  });
}
