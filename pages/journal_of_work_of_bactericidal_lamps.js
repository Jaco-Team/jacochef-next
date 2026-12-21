import React, { Fragment } from "react";

import Grid from "@mui/material/Grid";
import Button from "@mui/material/Button";

import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";

import Backdrop from "@mui/material/Backdrop";
import CircularProgress from "@mui/material/CircularProgress";

import { MySelect, MyDatePickerNewViews } from "@/ui/Forms";

import { api_laravel } from "@/src/api_new";
// import { api_laravel_local as api_laravel } from "@/src/api_new";

import dayjs from "dayjs";
import "dayjs/locale/ru"; // импортируем русскую локаль
import handleUserAccess from "@/src/helpers/access/handleUserAccess";
import TestAccess from "@/ui/TestAccess";
import MyAlert from "@/ui/MyAlert";
import { formatDateMin } from "@/src/helpers/ui/formatDate";
import Lamps_Modal_Add_Active from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Add_Active";
import Lamps_Modal_Add from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Add";
import Lamps_Modal_Replace from "@/components/journal_of_work_of_bactericidal_lamps/Lamps_Modal_Replace";
import isJournalId from "@/components/journal_of_work_of_bactericidal_lamps/isJournalId";
import { Box, Paper, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import { JacoStatusChip } from "@/design-system/shared/ui";

const INACTIVE_CELL_STYLE = { backgroundColor: "#F3F3F4", color: "#5F6368" };

const EMPTY_JOURNAL = {
  journalLoaded: false,
  modalAddLamp: false,
  modalAddActiveLamp: false,
  modalReplaceLamp: false,
  replaceLamp: null,
  lampList: [],
  restorableLamps: [],
  lampListActive: [],
  itemEdit: null,
  lampEdit: null,
  typeActive: null,
};

const isLampActive = (lamp) => Number(lamp?.is_active ?? 1) === 1;

const lampStatus = (lamp) => {
  if (isLampActive(lamp)) return "Работает";
  return lamp?.removed_at ? `Заменена ${dayjs(lamp.removed_at).format("DD.MM")}` : "Выведена";
};

class Journal_of_work_of_bactericidal_lamps_ extends React.Component {
  constructor(props) {
    super(props);

    this.settingsRequest = null;
    this.loadingSettingsRequest = null;
    this.lampsRequest = null;
    this.loadingLampsRequest = null;
    this.lampsContext = 0;
    this.dialogContext = 0;

    this.state = {
      module: "journal_of_work_of_bactericidal_lamps",
      module_name: "",
      access: null,
      is_load: false,

      points: [],
      point: "0",

      type: "",
      pointModal: "",
      fullScreen: false,

      openAlert: false,
      err_status: true,
      err_text: "",

      ...EMPTY_JOURNAL,

      date_start: formatDateMin(new Date()),
      date_end: formatDateMin(new Date()),
    };
  }

  async componentDidMount() {
    return this.loadSettings();
  }

  async loadSettings() {
    const request = {};
    this.settingsRequest = request;
    this.loadingSettingsRequest = request;
    this.lampsContext += 1;
    this.lampsRequest = null;
    this.loadingLampsRequest = null;
    const data = await this.getData("get_all").catch(() => null);

    if (this.settingsRequest !== request) return;
    this.loadingSettingsRequest = null;

    if (
      data?.st === false ||
      !Array.isArray(data?.point_list) ||
      data.point_list.some((point) => point?.id == null || typeof point.name !== "string") ||
      typeof data?.module_info?.name !== "string"
    ) {
      return this.showAlert(data?.text || "Не удалось загрузить настройки журнала");
    }

    this.setState({
      points: data.point_list,
      point: data.point_list[0]?.id ?? "0",
      module_name: data.module_info.name,
      access: data.access,
    });

    document.title = data.module_info.name;

    if (data.point_list.length) {
      setTimeout(() => {
        if (this.settingsRequest !== request) return;
        this.getLamps();
      }, 500);
    }
  }

  getData = (method, data = {}, dop_type = {}) => {
    const settingsRequest = this.settingsRequest;
    const lampsRequest = this.lampsRequest;
    this.setState({
      is_load: true,
    });

    let res = api_laravel(this.state.module, method, data, dop_type)
      .then((result) => {
        if (method === "export_file_xls") {
          return result;
        } else {
          return result.data;
        }
      })
      .finally(() => {
        setTimeout(() => {
          if (
            this.loadingSettingsRequest ||
            settingsRequest !== this.settingsRequest ||
            this.loadingLampsRequest ||
            lampsRequest !== this.lampsRequest
          )
            return;
          this.setState({
            is_load: false,
          });
        }, 500);
      });

    return res;
  };

  handleResize() {
    if (window.innerWidth < 601) {
      this.setState({
        fullScreen: true,
      });
    } else {
      this.setState({
        fullScreen: false,
      });
    }
  }

  changePoint(event) {
    const data = event.target.value;
    this.lampsContext += 1;

    this.setState({
      point: data,
      ...EMPTY_JOURNAL,
    });

    setTimeout(() => {
      this.getLamps();
    }, 500);
  }

  async getLamps() {
    if (!this.state.points.length) {
      return this.loadSettings();
    }

    const data = {
      point_id: this.state.point,
      date_start: dayjs(this.state.date_start).format("YYYY-MM"),
      date_end: dayjs(this.state.date_end).format("YYYY-MM"),
    };

    const request = { context: this.lampsContext, point: data.point_id };
    this.lampsRequest = request;
    this.loadingLampsRequest = request;
    const res = await this.getData("get_lamps", data).catch(() => null);

    if (this.lampsRequest !== request) return;
    this.loadingLampsRequest = null;
    if (request.context !== this.lampsContext || String(request.point) !== String(this.state.point))
      return;

    if (!res?.st || !Array.isArray(res.list) || !Array.isArray(res.active_lamp)) {
      if (!this.state.modalAddLamp && !this.state.modalAddActiveLamp && !this.state.modalReplaceLamp) {
        this.setState(EMPTY_JOURNAL);
      }
      return this.showAlert(res?.text || "Не удалось загрузить журнал");
    }
    this.setState({
      journalLoaded: true,
      lampList: res.list,
      lampListActive: res.active_lamp,
      restorableLamps: Array.isArray(res.restorable_lamps) ? res.restorable_lamps : [],
    });
  }

  async saveJournal(method, data, { error, close, success = "Успешно сохранено!" }) {
    if (!this.state.journalLoaded || !isJournalId(this.state.point)) return;
    const context = this.lampsContext;
    const dialog = this.dialogContext;
    const res = await this.getData(method, { ...data, point_id: this.state.point }).catch(() => null);
    if (context !== this.lampsContext) return;
    if (!res?.st) {
      return this.showAlert(res?.text || error);
    }
    if (dialog === this.dialogContext) {
      this.showAlert(success, true);
      this.setState(close);
    }
    setTimeout(() => {
      if (context === this.lampsContext) this.getLamps();
    }, 500);
  }

  add(data) {
    return this.saveJournal("add_lamp", data, {
      error: "Не удалось сохранить лампу",
      close: { modalAddLamp: false },
    });
  }

  addActive(data) {
    return this.saveJournal("add_lamp_active", data, {
      error: "Не удалось сохранить активацию",
      close: { modalAddActiveLamp: false },
    });
  }

  openDialog(fields) {
    this.dialogContext += 1;
    this.setState(fields);
  }

  openModalAddLamp() {
    this.openDialog({
      modalAddLamp: true,
      lampEdit: null,
    });
  }

  editLamp(item) {
    if (!isLampActive(item) || !isJournalId(item?.id)) return;
    this.openDialog({
      modalAddLamp: true,
      lampEdit: item,
    });
  }

  openModalAddActiveLamp(item, typeActive) {
    this.openDialog({
      modalAddActiveLamp: true,
      itemEdit: item,
      typeActive,
    });
  }

  editActiveLamp(item, typeActive) {
    const lamp = this.state.lampList.find((lamp) => String(lamp.id) === String(item.lamp_id));
    if (!lamp || !isJournalId(item.id)) return;

    this.openModalAddActiveLamp({ ...item, name: lamp.name, is_active: lamp.is_active }, typeActive);
  }

  async download() {
    const date_start = dayjs(this.state.date_start).format("YYYY-MM");
    const date_end = dayjs(this.state.date_end).format("YYYY-MM");

    let data = {
      date_start,
      date_end,
      point_id: this.state.point,
    };

    const dop_type = {
      responseType: "blob",
    };

    const res = await this.getData("export_file_xls", data, dop_type).catch(() => null);

    if (!(res instanceof Blob) || res.size === 0) {
      return this.showAlert("Не удалось скачать журнал");
    }

    const url = window.URL.createObjectURL(new Blob([res]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute(
      "download",
      `Журнал учета работы бактерицидных ламп ${date_start}_${date_end}.xlsx`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  changeDateRange(type, data) {
    this.setState({
      [type]: data,
    });
  }

  showAlert(err_text, err_status = false) {
    this.setState({
      openAlert: true,
      err_status,
      err_text,
    });
  }

  changeLamp(data) {
    return this.saveJournal("changeLamp", data, {
      error: "Не удалось заменить лампу",
      close: { modalAddActiveLamp: false, modalReplaceLamp: false },
    });
  }

  openReplaceLamp(lamp) {
    this.openDialog({
      modalAddLamp: false,
      modalReplaceLamp: true,
      replaceLamp: lamp,
    });
  }

  restoreLamp(lamp) {
    return this.saveJournal("restore_lamp", { lamp_id: lamp.id }, {
      error: "Не удалось вернуть лампу",
      success: "Лампа возвращена в журнал",
      close: { modalAddLamp: false },
    });
  }

  canAccess(key) {
    const { userCan } = handleUserAccess(this.state.access);
    return userCan("access", key);
  }

  render() {
    return (
      <>
        <Backdrop
          open={this.state.is_load}
          style={{ zIndex: 99 }}
        >
          <CircularProgress color="inherit" />
        </Backdrop>
        <MyAlert
          isOpen={this.state.openAlert}
          onClose={() => this.setState({ openAlert: false })}
          status={this.state.err_status}
          text={this.state.err_text}
        />
        {/* <TestAccess 
          access={this.state.access} 
          setAccess={(access) => this.setState({access})} 
        /> */}
        <Lamps_Modal_Add
          open={this.state.modalAddLamp}
          add={this.add.bind(this)}
          showAlert={this.showAlert.bind(this)}
          onClose={() => this.setState({ modalAddLamp: false })}
          fullScreen={this.state.fullScreen}
          lampEdit={this.state.lampEdit}
          activeLamps={this.state.lampList.filter(isLampActive)}
          restorableLamps={this.state.restorableLamps}
          onEdit={this.editLamp.bind(this)}
          onReplace={this.openReplaceLamp.bind(this)}
          onRestore={this.restoreLamp.bind(this)}
        />
        <Lamps_Modal_Replace
          open={this.state.modalReplaceLamp}
          onClose={() => this.setState({ modalReplaceLamp: false })}
          lamp={this.state.replaceLamp}
          canEditPastDate={this.canAccess("lamp_past_date")}
          replace={this.changeLamp.bind(this)}
          fullScreen={this.state.fullScreen}
          showAlert={this.showAlert.bind(this)}
        />
        <Lamps_Modal_Add_Active
          key={this.state.point}
          open={this.state.modalAddActiveLamp}
          add={this.addActive.bind(this)}
          onClose={() => this.setState({ modalAddActiveLamp: false })}
          fullScreen={this.state.fullScreen}
          itemEdit={this.state.itemEdit}
          changeLamp={this.changeLamp.bind(this)}
          typeActive={this.state.typeActive}
          showAlert={this.showAlert.bind(this)}
        />
        <Grid
          container
          spacing={3}
          className="container_first_child"
        >
          <Grid
            size={{
              xs: 12,
              sm: 12,
            }}
          >
            <h1>{this.state.module_name}</h1>
          </Grid>

          <Grid
            size={{
              xs: 12,
              sm: 6,
            }}
          >
            <MyDatePickerNewViews
              label="Дата от"
              views={["month", "year"]}
              value={this.state.date_start}
              func={this.changeDateRange.bind(this, "date_start")}
            />
          </Grid>
          <Grid
            size={{
              xs: 12,
              sm: 6,
            }}
          >
            <MyDatePickerNewViews
              label="Дата до"
              views={["month", "year"]}
              value={this.state.date_end}
              func={this.changeDateRange.bind(this, "date_end")}
            />
          </Grid>
          <Grid
            size={{
              xs: 12,
              sm: 6,
            }}
          >
            <MySelect
              id="select_point"
              is_none={false}
              data={this.state.points}
              value={this.state.point}
              func={this.changePoint.bind(this)}
              label="Точка"
            />
          </Grid>

          <Grid
            size={{
              xs: 12,
              sm: 6,
            }}
          >
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
              <Button
                variant="contained"
                onClick={this.getLamps.bind(this)}
              >
                Обновить данные
              </Button>
              {this.canAccess("export_excel") && (
                <Button
                  variant="text"
                  startIcon={<FileDownloadOutlinedIcon />}
                  onClick={this.download.bind(this)}
                >
                  Скачать файл XLS
                </Button>
              )}
            </Box>
          </Grid>

          <Grid size={12}>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
              }}
            >
              <Box>
                <Typography
                  component="h2"
                  variant="h6"
                  sx={{ fontWeight: 700 }}
                >
                  Лампы кафе
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                >
                  Поменяли лампу на месте — нажмите «Заменить» у неё, а не «Новая лампа».
                </Typography>
              </Box>
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<AddIcon />}
                disabled={!this.state.journalLoaded}
                onClick={this.openModalAddLamp.bind(this)}
              >
                Новая лампа
              </Button>
            </Box>
          </Grid>

          <Grid
            size={{
              xs: 12,
              sm: 12,
            }}
            sx={{
              mt: 3,
              mb: 5,
            }}
          >
            <TableContainer
              component={Paper}
              sx={{ borderRadius: 2 }}
            >
              <Table
                sx={{
                  borderCollapse: "collapse", // classic grid
                  "& th, & td": {
                    border: "1px solid #e5e5e5",
                    textAlign: "center",
                    verticalAlign: "middle",
                  },
                }}
              >
                <TableHead>
                  <TableRow>
                    <TableCell rowSpan={6}>Дата проверки</TableCell>
                  </TableRow>
                  <TableRow>
                    {this.state.lampList.map((item, key) => (
                      <TableCell
                        key={key}
                        colSpan={3}
                        style={{
                          textAlign: "center",
                          ...(isLampActive(item) ? {} : INACTIVE_CELL_STYLE),
                        }}
                      >
                        Размещение: {item.place}
                      </TableCell>
                    ))}

                    <TableCell rowSpan={6}>Подпись менеджера смены</TableCell>
                  </TableRow>
                  <TableRow>
                    {this.state.lampList.map((item, key) => (
                      <TableCell
                        key={key}
                        colSpan={3}
                        style={{
                          textAlign: "center",
                          ...(isLampActive(item)
                            ? { cursor: "pointer", color: "red" }
                            : INACTIVE_CELL_STYLE),
                        }}
                        onClick={isLampActive(item) ? this.editLamp.bind(this, item) : undefined}
                      >
                        Модель: {item.name}
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    {this.state.lampList.map((item, key) => (
                      <TableCell
                        key={key}
                        colSpan={3}
                        style={{
                          textAlign: "center",
                          ...(isLampActive(item) ? {} : INACTIVE_CELL_STYLE),
                        }}
                      >
                        Ресурс лампы: {item.resource}
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    {this.state.lampList.map((item, key) => (
                      <TableCell
                        key={key}
                        colSpan={3}
                        style={{
                          textAlign: "center",
                          ...(isLampActive(item) ? {} : INACTIVE_CELL_STYLE),
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: 1,
                          }}
                        >
                          {item.number != null && <Typography variant="body2">№{item.number}</Typography>}
                          <JacoStatusChip
                            label={lampStatus(item)}
                            tone={isLampActive(item) ? "success" : "neutral"}
                            variant="soft"
                          />
                          {isLampActive(item) && (
                            <>
                              <Button
                                size="small"
                                variant="outlined"
                                color="inherit"
                                onClick={this.editLamp.bind(this, item)}
                              >
                                Изменить
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                color="warning"
                                onClick={this.openReplaceLamp.bind(this, item)}
                              >
                                Заменить
                              </Button>
                            </>
                          )}
                        </Box>
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    {this.state.lampList.map((item, key) => (
                      <Fragment key={item.id || key}>
                        <TableCell style={{ textAlign: "center" }}>Включение</TableCell>
                        <TableCell style={{ textAlign: "center" }}>Выключение</TableCell>
                        <TableCell style={{ textAlign: "center" }}>Время работы</TableCell>
                      </Fragment>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {this.state.lampListActive.map((item, key) => (
                    <TableRow
                      key={key}
                      style={{ cursor: "pointer" }}
                      hover
                    >
                      <TableCell>{item.date}</TableCell>

                      {item.lamps.map((lamp, k) => (
                        <Fragment key={k}>
                          <TableCell
                            style={{
                              textAlign: "center",
                              color: "red",
                            }}
                            onClick={
                              lamp.id == ""
                                ? () => {}
                                : this.editActiveLamp.bind(this, lamp, "edit")
                            }
                          >
                            {lamp.only_time_start}
                          </TableCell>
                          <TableCell
                            style={{ textAlign: "center", color: "red" }}
                            onClick={
                              lamp.id == ""
                                ? () => {}
                                : this.editActiveLamp.bind(this, lamp, "edit")
                            }
                          >
                            {lamp.only_time_end}
                          </TableCell>
                          <TableCell
                            style={{
                              textAlign: "center",
                              color: "red",
                            }}
                            onClick={
                              lamp.id == ""
                                ? () => {}
                                : this.editActiveLamp.bind(this, lamp, "edit")
                            }
                          >
                            {lamp.diff}
                          </TableCell>
                        </Fragment>
                      ))}

                      <TableCell>{item.manager}</TableCell>
                    </TableRow>
                  ))}

                  <TableRow>
                    <TableCell />
                    {this.state.lampList.map((item, key) => (
                      <TableCell
                        colSpan={3}
                        key={key}
                        style={{ textAlign: "center" }}
                      >
                        {isLampActive(item) ? (
                          <Button
                            variant="contained"
                            onClick={this.openModalAddActiveLamp.bind(this, item, "new")}
                            sx={{ w: "100%" }}
                          >
                            Добавить активацию
                          </Button>
                        ) : (
                          <Typography
                            variant="body2"
                            color="text.secondary"
                          >
                            Только просмотр
                          </Typography>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>

                  <TableRow>
                    <TableCell>Отработано часов</TableCell>

                    {this.state.lampList.map((lamp, k) => (
                      <Fragment key={k}>
                        <TableCell style={{ textAlign: "center" }}></TableCell>
                        <TableCell style={{ textAlign: "center" }}></TableCell>
                        <TableCell style={{ textAlign: "center" }}>{lamp.svod}</TableCell>
                      </Fragment>
                    ))}

                    <TableCell></TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>
        </Grid>
      </>
    );
  }
}

export default function Journal_of_work_of_bactericidal_lamps() {
  return <Journal_of_work_of_bactericidal_lamps_ />;
}

export async function getServerSideProps({ res }) {
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=3600");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version",
  );
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,DELETE,PATCH,POST,PUT");

  return {
    props: {},
  };
}
